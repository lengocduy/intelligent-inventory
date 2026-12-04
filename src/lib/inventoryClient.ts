import {
  API_ROUTES,
  CORRELATION_ID_HEADER,
  ERROR_CODES,
  TRACEPARENT_HEADER,
} from '@/lib/constants';
import { logger } from '@/lib/logger';
import type {
  ApiErrorEnvelope,
  UpdateActionPayload,
  Vehicle,
  VehicleAction,
  VehiclesResponse,
} from '@/types';

export type ApiErrorCategory = 'network' | 'validation' | 'server';

export const READ_ONLY_VEHICLES_STORAGE_KEY =
  'intelligent-inventory:readonly-vehicles';
export const READ_ONLY_ACTIONS_STORAGE_KEY =
  'intelligent-inventory:readonly-actions';

export interface FetchVehiclesParams {
  make?: string;
  model?: string;
  agingOnly?: boolean;
}

export interface FetchVehiclesResult extends VehiclesResponse {
  correlationId: string;
  readOnlyFallback: boolean;
}

export interface UpdateVehicleActionOptions {
  vehicle?: Vehicle;
}

export interface UpdateVehicleActionResult {
  vehicle: Vehicle;
  correlationId: string;
  readOnlyFallback: boolean;
}

export class InventoryApiError extends Error {
  readonly category: ApiErrorCategory;
  readonly code: string;
  readonly status: number;
  readonly correlationId: string;

  constructor(params: {
    message: string;
    category: ApiErrorCategory;
    code: string;
    status: number;
    correlationId: string;
  }) {
    super(params.message);
    this.name = 'InventoryApiError';
    this.category = params.category;
    this.code = params.code;
    this.status = params.status;
    this.correlationId = params.correlationId;
  }
}

const inMemoryVehiclesById = new Map<string, Vehicle>();

export function clearInventoryClientCache(): void {
  inMemoryVehiclesById.clear();
}

function getApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_BASE_URL ?? '';
  return configured.trim().replace(/\/+$/, '');
}

function randomHex(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < byteLength; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }

  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join(
    '',
  );
}

export function generateCorrelationId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  const hex = randomHex(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

export function generateTraceparent(): string {
  const traceId = randomHex(16);
  const spanId = randomHex(8);
  return `00-${traceId}-${spanId}-01`;
}

function buildTraceRequestHeaders(
  correlationId: string,
  traceparent: string,
  extraHeaders?: Record<string, string>,
): Record<string, string> {
  return {
    [CORRELATION_ID_HEADER]: correlationId,
    [TRACEPARENT_HEADER]: traceparent,
    ...extraHeaders,
  };
}

function categorizeHttpStatus(status: number): ApiErrorCategory {
  return status >= 500 ? 'server' : 'validation';
}

function isApiErrorEnvelope(value: unknown): value is ApiErrorEnvelope {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const maybeEnvelope = value as { error?: unknown };
  if (typeof maybeEnvelope.error !== 'object' || maybeEnvelope.error === null) {
    return false;
  }
  const detail = maybeEnvelope.error as Record<string, unknown>;
  return (
    typeof detail.code === 'string' && typeof detail.message === 'string'
  );
}

async function normalizeHttpError(
  response: Response,
  requestCorrelationId: string,
): Promise<InventoryApiError> {
  const headerCorrelationId =
    response.headers.get(CORRELATION_ID_HEADER)?.trim() || requestCorrelationId;

  let code: string =
    response.status >= 500
      ? ERROR_CODES.INTERNAL_ERROR
      : ERROR_CODES.VALIDATION_ERROR;
  let message = response.statusText || `Request failed with status ${response.status}.`;
  let correlationId = headerCorrelationId;

  try {
    const body: unknown = await response.json();
    if (isApiErrorEnvelope(body)) {
      code = body.error.code;
      message = body.error.message;
      if (body.error.correlationId?.trim()) {
        correlationId = body.error.correlationId.trim();
      }
    }
  } catch {
    // Non-JSON error response; retain fallback code/message/correlationId.
  }

  return new InventoryApiError({
    message,
    category: categorizeHttpStatus(response.status),
    code,
    status: response.status,
    correlationId,
  });
}

function getStorage(): Storage | null {
  if (typeof globalThis.localStorage === 'undefined') {
    return null;
  }
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

function readStoredJson<T>(key: string, fallback: T): T {
  const storage = getStorage();
  if (!storage) {
    return fallback;
  }
  try {
    const raw = storage.getItem(key);
    if (!raw) {
      return fallback;
    }
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStoredJson(key: string, value: unknown): void {
  const storage = getStorage();
  if (!storage) {
    return;
  }
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota or restricted-storage errors in fallback path.
  }
}

interface StoredReadOnlyActionRecord {
  currentAction: VehicleAction;
  actionHistory: VehicleAction[];
}

function persistReadOnlyFallbackAction(
  vehicleId: string,
  newAction: VehicleAction,
  baseVehicle?: Vehicle,
): Vehicle {
  const storedActions = readStoredJson<Record<string, StoredReadOnlyActionRecord>>(
    READ_ONLY_ACTIONS_STORAGE_KEY,
    {},
  );
  const existingRecord = storedActions[vehicleId];
  const priorHistory =
    baseVehicle?.actionHistory ?? existingRecord?.actionHistory ?? [];
  const nextHistory = [newAction, ...priorHistory];

  storedActions[vehicleId] = {
    currentAction: newAction,
    actionHistory: nextHistory,
  };
  writeStoredJson(READ_ONLY_ACTIONS_STORAGE_KEY, storedActions);

  const updatedVehicle: Vehicle = baseVehicle
    ? {
        ...baseVehicle,
        currentAction: newAction,
        actionHistory: nextHistory,
      }
    : {
        id: vehicleId,
        vin: '',
        stockNumber: '',
        make: '',
        model: '',
        year: 0,
        price: 0,
        arrivedAt: '',
        daysInInventory: 0,
        currentAction: newAction,
        actionHistory: nextHistory,
      };

  if (baseVehicle) {
    inMemoryVehiclesById.set(vehicleId, updatedVehicle);
  }

  const cachedVehicles =
    inMemoryVehiclesById.size > 0
      ? Array.from(inMemoryVehiclesById.values())
      : readStoredJson<Vehicle[]>(READ_ONLY_VEHICLES_STORAGE_KEY, []);

  if (cachedVehicles.length > 0) {
    const merged = cachedVehicles.map((vehicle) =>
      vehicle.id === vehicleId ? updatedVehicle : vehicle,
    );
    writeStoredJson(READ_ONLY_VEHICLES_STORAGE_KEY, merged);
  }

  return updatedVehicle;
}

function readVehiclesFromReadOnlyFallback(): Vehicle[] {
  const storedVehicles = readStoredJson<Vehicle[]>(
    READ_ONLY_VEHICLES_STORAGE_KEY,
    [],
  );
  const baseVehicles =
    storedVehicles.length > 0
      ? storedVehicles
      : Array.from(inMemoryVehiclesById.values());

  const storedActions = readStoredJson<Record<string, StoredReadOnlyActionRecord>>(
    READ_ONLY_ACTIONS_STORAGE_KEY,
    {},
  );

  return baseVehicles.map((vehicle) => {
    const override = storedActions[vehicle.id];
    if (!override) {
      return vehicle;
    }
    return {
      ...vehicle,
      currentAction: override.currentAction,
      actionHistory: override.actionHistory,
    };
  });
}

function logApiError(
  event: string,
  error: InventoryApiError,
  durationMs: number,
  extraMetadata?: Record<string, string | number | boolean>,
): void {
  const logPayload = {
    event,
    correlationId: error.correlationId,
    durationMs,
    metadata: {
      category: error.category,
      status: error.status,
      code: error.code,
      ...extraMetadata,
    },
  };

  if (error.category === 'validation') {
    logger.warn(logPayload);
  } else {
    logger.error(logPayload);
  }
}

export async function fetchVehicles(
  params?: FetchVehiclesParams,
): Promise<FetchVehiclesResult> {
  const startedAt = Date.now();
  const correlationId = generateCorrelationId();
  const traceparent = generateTraceparent();

  const searchParams = new URLSearchParams();
  if (params?.make?.trim()) {
    searchParams.set('make', params.make.trim());
  }
  if (params?.model?.trim()) {
    searchParams.set('model', params.model.trim());
  }
  if (params?.agingOnly) {
    searchParams.set('agingOnly', 'true');
  }

  const query = searchParams.toString();
  const url = `${getApiBaseUrl()}${API_ROUTES.VEHICLES}${query ? `?${query}` : ''}`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'GET',
      headers: buildTraceRequestHeaders(correlationId, traceparent),
    });
  } catch (error) {
    const networkError = new InventoryApiError({
      message:
        error instanceof Error && error.message
          ? error.message
          : 'Network error while fetching vehicle inventory.',
      category: 'network',
      code: 'NETWORK_ERROR',
      status: 0,
      correlationId,
    });
    logApiError('client.vehicles.fetch_failed', networkError, Date.now() - startedAt);
    throw networkError;
  }

  if (!response.ok) {
    const apiError = await normalizeHttpError(response, correlationId);

    if (
      apiError.status === 503 &&
      apiError.code === ERROR_CODES.STORE_READ_ONLY
    ) {
      const items = readVehiclesFromReadOnlyFallback();
      logger.warn({
        event: 'client.vehicles.readonly_fallback',
        correlationId: apiError.correlationId,
        durationMs: Date.now() - startedAt,
        metadata: {
          status: apiError.status,
          code: apiError.code,
          returnedCount: items.length,
        },
      });
      return {
        items,
        total: items.length,
        correlationId: apiError.correlationId,
        readOnlyFallback: true,
      };
    }

    logApiError('client.vehicles.fetch_failed', apiError, Date.now() - startedAt);
    throw apiError;
  }

  const data = (await response.json()) as VehiclesResponse;
  const responseCorrelationId =
    response.headers.get(CORRELATION_ID_HEADER)?.trim() || correlationId;

  inMemoryVehiclesById.clear();
  for (const vehicle of data.items) {
    inMemoryVehiclesById.set(vehicle.id, vehicle);
  }

  logger.info({
    event: 'client.vehicles.fetched',
    correlationId: responseCorrelationId,
    durationMs: Date.now() - startedAt,
    metadata: {
      total: data.total,
      returnedCount: data.items.length,
    },
  });

  return {
    items: data.items,
    total: data.total,
    correlationId: responseCorrelationId,
    readOnlyFallback: false,
  };
}

export async function updateVehicleAction(
  vehicleId: string,
  payload: UpdateActionPayload,
  options?: UpdateVehicleActionOptions,
): Promise<UpdateVehicleActionResult> {
  const startedAt = Date.now();
  const correlationId = generateCorrelationId();
  const traceparent = generateTraceparent();
  const trimmedNote = payload.note?.trim();

  const url = `${getApiBaseUrl()}${API_ROUTES.vehicleAction(vehicleId)}`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'PATCH',
      headers: buildTraceRequestHeaders(correlationId, traceparent, {
        'Content-Type': 'application/json',
      }),
      body: JSON.stringify({
        actionStatus: payload.actionStatus,
        ...(trimmedNote ? { note: trimmedNote } : {}),
      }),
    });
  } catch (error) {
    const networkError = new InventoryApiError({
      message:
        error instanceof Error && error.message
          ? error.message
          : 'Network error while updating vehicle action.',
      category: 'network',
      code: 'NETWORK_ERROR',
      status: 0,
      correlationId,
    });
    logApiError(
      'client.vehicle_action.update_failed',
      networkError,
      Date.now() - startedAt,
      { vehicleId },
    );
    throw networkError;
  }

  if (!response.ok) {
    const apiError = await normalizeHttpError(response, correlationId);

    if (
      apiError.status === 503 &&
      apiError.code === ERROR_CODES.STORE_READ_ONLY
    ) {
      const baseVehicle =
        options?.vehicle ?? inMemoryVehiclesById.get(vehicleId);
      const newAction: VehicleAction = {
        status: payload.actionStatus,
        ...(trimmedNote ? { note: trimmedNote } : {}),
        updatedAt: new Date().toISOString(),
      };
      const updatedVehicle = persistReadOnlyFallbackAction(
        vehicleId,
        newAction,
        baseVehicle,
      );

      logger.warn({
        event: 'client.vehicle_action.readonly_fallback',
        correlationId: apiError.correlationId,
        durationMs: Date.now() - startedAt,
        metadata: {
          vehicleId,
          actionStatus: payload.actionStatus,
          hasNote: Boolean(trimmedNote),
          status: apiError.status,
          code: apiError.code,
        },
      });

      return {
        vehicle: updatedVehicle,
        correlationId: apiError.correlationId,
        readOnlyFallback: true,
      };
    }

    logApiError(
      'client.vehicle_action.update_failed',
      apiError,
      Date.now() - startedAt,
      { vehicleId },
    );
    throw apiError;
  }

  const updatedVehicle = (await response.json()) as Vehicle;
  const responseCorrelationId =
    response.headers.get(CORRELATION_ID_HEADER)?.trim() || correlationId;

  inMemoryVehiclesById.set(updatedVehicle.id, updatedVehicle);

  logger.info({
    event: 'client.vehicle_action.updated',
    correlationId: responseCorrelationId,
    durationMs: Date.now() - startedAt,
    metadata: {
      vehicleId,
      actionStatus: payload.actionStatus,
      hasNote: Boolean(trimmedNote),
    },
  });

  return {
    vehicle: updatedVehicle,
    correlationId: responseCorrelationId,
    readOnlyFallback: false,
  };
}
