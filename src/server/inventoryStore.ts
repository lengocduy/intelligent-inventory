import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import seedVehiclesData from '@/data/seedVehicles.json';
import type { ActionStatus, Vehicle, VehicleAction } from '@/types';

const READ_ONLY_FS_CODES = new Set(['EROFS', 'EACCES', 'EPERM']);
const writeLocks = new Map<string, Promise<void>>();

export class StoreReadOnlyError extends Error {
  readonly code = 'STORE_READ_ONLY';

  constructor(message = 'Inventory store is read-only and cannot persist changes.') {
    super(message);
    this.name = 'StoreReadOnlyError';
  }
}

export class VehicleNotFoundError extends Error {
  readonly code = 'NOT_FOUND';

  constructor(vehicleId: string) {
    super(`Vehicle with id "${vehicleId}" was not found.`);
    this.name = 'VehicleNotFoundError';
  }
}

export function getStorePath(): string {
  const customPath = process.env.INVENTORY_STORE_PATH?.trim();
  if (customPath) {
    return path.resolve(customPath);
  }
  return path.resolve(process.cwd(), '.data', 'inventory.json');
}

function cloneSeedVehicles(): Vehicle[] {
  return structuredClone(seedVehiclesData as Vehicle[]);
}

function isErrnoWithCode(error: unknown, code: string): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as NodeJS.ErrnoException).code === code
  );
}

function isReadOnlyFsError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null || !('code' in error)) {
    return false;
  }
  const code = (error as NodeJS.ErrnoException).code;
  return typeof code === 'string' && READ_ONLY_FS_CODES.has(code);
}

async function withWriteLock<T>(storePath: string, fn: () => Promise<T>): Promise<T> {
  const previous = writeLocks.get(storePath) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = previous.then(() => current);
  writeLocks.set(storePath, chained);

  await previous;
  try {
    return await fn();
  } finally {
    release();
    if (writeLocks.get(storePath) === chained) {
      writeLocks.delete(storePath);
    }
  }
}

async function readStoreFile(storePath: string): Promise<Vehicle[] | null> {
  try {
    const raw = await fs.readFile(storePath, 'utf-8');
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      throw new Error('Corrupted inventory store format: expected JSON array.');
    }
    return parsed as Vehicle[];
  } catch (error) {
    if (isErrnoWithCode(error, 'ENOENT')) {
      return null;
    }
    throw error;
  }
}

async function writeVehiclesAtomic(storePath: string, vehicles: Vehicle[]): Promise<void> {
  const dir = path.dirname(storePath);
  const tmpPath = `${storePath}.${process.pid}.${randomUUID()}.tmp`;
  const payload = `${JSON.stringify(vehicles, null, 2)}\n`;

  try {
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(tmpPath, payload, 'utf-8');
    await fs.rename(tmpPath, storePath);
  } catch (error) {
    await fs.unlink(tmpPath).catch(() => undefined);
    if (isReadOnlyFsError(error)) {
      throw new StoreReadOnlyError();
    }
    throw error;
  }
}

/**
 * Reads all vehicles from the runtime JSON store, seeding from `seedVehicles.json` on first read.
 * If the filesystem is read-only during initial seeding, returns an in-memory copy of the seed data.
 */
export async function readVehicles(): Promise<Vehicle[]> {
  const storePath = getStorePath();
  const existing = await readStoreFile(storePath);
  if (existing !== null) {
    return existing;
  }

  return withWriteLock(storePath, async () => {
    const rechecked = await readStoreFile(storePath);
    if (rechecked !== null) {
      return rechecked;
    }

    const seeded = cloneSeedVehicles();
    try {
      await writeVehiclesAtomic(storePath, seeded);
    } catch (error) {
      if (error instanceof StoreReadOnlyError) {
        return seeded;
      }
      throw error;
    }
    return seeded;
  });
}

export interface UpdateVehicleActionInput {
  actionStatus: ActionStatus;
  note?: string;
}

/**
 * Atomically updates a vehicle's `currentAction` and prepends to `actionHistory`.
 * Throws `VehicleNotFoundError` (404) or `StoreReadOnlyError` (503) on failure.
 */
export async function updateVehicleAction(
  vehicleId: string,
  input: UpdateVehicleActionInput,
): Promise<Vehicle> {
  const storePath = getStorePath();

  return withWriteLock(storePath, async () => {
    let vehicles = await readStoreFile(storePath);
    if (vehicles === null) {
      vehicles = cloneSeedVehicles();
      await writeVehiclesAtomic(storePath, vehicles);
    }

    const index = vehicles.findIndex((vehicle) => vehicle.id === vehicleId);
    if (index === -1) {
      throw new VehicleNotFoundError(vehicleId);
    }

    const existing = vehicles[index];
    const trimmedNote = input.note?.trim();
    const newAction: VehicleAction = {
      status: input.actionStatus,
      updatedAt: new Date().toISOString(),
      ...(trimmedNote ? { note: trimmedNote } : {}),
    };

    const updatedVehicle: Vehicle = {
      ...existing,
      currentAction: newAction,
      actionHistory: [newAction, ...existing.actionHistory],
    };

    const nextVehicles = [...vehicles];
    nextVehicles[index] = updatedVehicle;

    await writeVehiclesAtomic(storePath, nextVehicles);
    return structuredClone(updatedVehicle);
  });
}
