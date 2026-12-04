import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET as getHealth } from '@/app/api/v1/health/route';
import { PATCH as patchVehicleAction } from '@/app/api/v1/vehicles/[id]/action/route';
import { GET as getVehicles } from '@/app/api/v1/vehicles/route';
import {
  CORRELATION_ID_HEADER,
  ERROR_CODES,
  MAX_NOTE_LENGTH,
  TRACEPARENT_HEADER,
} from '@/lib/constants';
import type { ApiErrorEnvelope, HealthResponse, Vehicle, VehiclesResponse } from '@/types';

describe('/api/v1 Route Handlers', () => {
  const originalStorePath = process.env.INVENTORY_STORE_PATH;
  let tempDir = '';
  let storePath = '';

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'inventory-api-test-'));
    storePath = path.join(tempDir, 'inventory.json');
    process.env.INVENTORY_STORE_PATH = storePath;
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    if (tempDir) {
      await fs.rm(tempDir, { recursive: true, force: true });
      tempDir = '';
    }
  });

  afterAll(() => {
    if (originalStorePath === undefined) {
      delete process.env.INVENTORY_STORE_PATH;
    } else {
      process.env.INVENTORY_STORE_PATH = originalStorePath;
    }
  });

  describe('GET /api/v1/health', () => {
    it('returns 200 ok with timestamp and echoes trace headers', async () => {
      const correlationId = 'corr-health-123';
      const traceparent = '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01';

      const request = new Request('http://localhost/api/v1/health', {
        headers: {
          [CORRELATION_ID_HEADER]: correlationId,
          [TRACEPARENT_HEADER]: traceparent,
        },
      });

      const response = await getHealth(request);
      expect(response.status).toBe(200);
      expect(response.headers.get(CORRELATION_ID_HEADER)).toBe(correlationId);
      expect(response.headers.get(TRACEPARENT_HEADER)).toBe(traceparent);

      const body = (await response.json()) as HealthResponse;
      expect(body.status).toBe('ok');
      expect(Number.isNaN(Date.parse(body.timestamp))).toBe(false);
    });
  });

  describe('GET /api/v1/vehicles', () => {
    it('seeds the runtime store on first read and returns 20 vehicles including 90-day boundary', async () => {
      const correlationId = 'corr-vehicles-001';
      const request = new Request('http://localhost/api/v1/vehicles', {
        headers: {
          [CORRELATION_ID_HEADER]: correlationId,
        },
      });

      const response = await getVehicles(request);
      expect(response.status).toBe(200);
      expect(response.headers.get(CORRELATION_ID_HEADER)).toBe(correlationId);

      const body = (await response.json()) as VehiclesResponse;
      expect(body.total).toBe(20);
      expect(body.items).toHaveLength(20);
      expect(body.items.some((v) => v.daysInInventory === 90)).toBe(true);
      expect(body.items.some((v) => v.daysInInventory > 90 && v.daysInInventory <= 120)).toBe(true);
      expect(body.items.some((v) => v.daysInInventory > 120)).toBe(true);

      const persistedRaw = await fs.readFile(storePath, 'utf-8');
      const persisted = JSON.parse(persistedRaw) as Vehicle[];
      expect(persisted).toHaveLength(20);
    });

    it('supports optional make, model, and agingOnly query parameters', async () => {
      const request = new Request(
        'http://localhost/api/v1/vehicles?make=Ford&agingOnly=true',
      );

      const response = await getVehicles(request);
      expect(response.status).toBe(200);

      const body = (await response.json()) as VehiclesResponse;
      expect(body.total).toBe(body.items.length);
      expect(body.items.length).toBeGreaterThan(0);
      for (const vehicle of body.items) {
        expect(vehicle.make).toBe('Ford');
        expect(vehicle.daysInInventory).toBeGreaterThan(90);
      }
    });
  });

  describe('PATCH /api/v1/vehicles/[id]/action', () => {
    it('persists action updates across fresh reads and prepends to actionHistory without logging notes', async () => {
      const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => undefined);
      const correlationId = 'corr-patch-001';
      const traceparent = '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01';
      const secretNote = '  Drop price by $1,200 for weekend clearance  ';

      const patchReq = new Request('http://localhost/api/v1/vehicles/veh-002/action', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          [CORRELATION_ID_HEADER]: correlationId,
          [TRACEPARENT_HEADER]: traceparent,
        },
        body: JSON.stringify({
          actionStatus: 'PRICE_REDUCTION_PLANNED',
          note: secretNote,
        }),
      });

      const patchRes = await patchVehicleAction(patchReq, {
        params: Promise.resolve({ id: 'veh-002' }),
      });

      expect(patchRes.status).toBe(200);
      expect(patchRes.headers.get(CORRELATION_ID_HEADER)).toBe(correlationId);
      expect(patchRes.headers.get(TRACEPARENT_HEADER)).toBe(traceparent);

      const updated = (await patchRes.json()) as Vehicle;
      expect(updated.id).toBe('veh-002');
      expect(updated.currentAction).not.toBeNull();
      expect(updated.currentAction?.status).toBe('PRICE_REDUCTION_PLANNED');
      expect(updated.currentAction?.note).toBe('Drop price by $1,200 for weekend clearance');
      expect(Number.isNaN(Date.parse(updated.currentAction!.updatedAt))).toBe(false);
      expect(updated.actionHistory[0]).toEqual(updated.currentAction);

      // Verify reload persistence via fresh GET
      const getRes = await getVehicles(new Request('http://localhost/api/v1/vehicles'));
      const list = (await getRes.json()) as VehiclesResponse;
      const reloadedVehicle = list.items.find((v) => v.id === 'veh-002');
      expect(reloadedVehicle?.currentAction).toEqual(updated.currentAction);
      expect(reloadedVehicle?.actionHistory).toHaveLength(1);

      // Verify structured logs never include free-text manager notes
      const allLoggedStrings = infoSpy.mock.calls.flat().join(' ');
      expect(allLoggedStrings).not.toContain('weekend clearance');
    });

    it('serializes concurrent PATCH requests without losing updates', async () => {
      const firstReq = new Request('http://localhost/api/v1/vehicles/veh-004/action', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actionStatus: 'MARKETING_BOOST', note: 'First' }),
      });
      const secondReq = new Request('http://localhost/api/v1/vehicles/veh-006/action', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actionStatus: 'TRANSFER_REQUESTED', note: 'Second' }),
      });

      const [res1, res2] = await Promise.all([
        patchVehicleAction(firstReq, { params: Promise.resolve({ id: 'veh-004' }) }),
        patchVehicleAction(secondReq, { params: Promise.resolve({ id: 'veh-006' }) }),
      ]);

      expect(res1.status).toBe(200);
      expect(res2.status).toBe(200);

      const getRes = await getVehicles(new Request('http://localhost/api/v1/vehicles'));
      const list = (await getRes.json()) as VehiclesResponse;
      expect(list.items.find((v) => v.id === 'veh-004')?.currentAction?.status).toBe(
        'MARKETING_BOOST',
      );
      expect(list.items.find((v) => v.id === 'veh-006')?.currentAction?.status).toBe(
        'TRANSFER_REQUESTED',
      );
    });

    it('returns 400 VALIDATION_ERROR for invalid actionStatus', async () => {
      const correlationId = 'corr-invalid-status';
      const req = new Request('http://localhost/api/v1/vehicles/veh-002/action', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          [CORRELATION_ID_HEADER]: correlationId,
        },
        body: JSON.stringify({ actionStatus: 'INVALID_STATUS' }),
      });

      const res = await patchVehicleAction(req, {
        params: Promise.resolve({ id: 'veh-002' }),
      });

      expect(res.status).toBe(400);
      expect(res.headers.get(CORRELATION_ID_HEADER)).toBe(correlationId);

      const body = (await res.json()) as ApiErrorEnvelope;
      expect(body.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);
      expect(body.error.correlationId).toBe(correlationId);
    });

    it('returns 400 VALIDATION_ERROR when note exceeds 500 characters', async () => {
      const req = new Request('http://localhost/api/v1/vehicles/veh-002/action', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actionStatus: 'NO_ACTION_NEEDED',
          note: 'x'.repeat(MAX_NOTE_LENGTH + 1),
        }),
      });

      const res = await patchVehicleAction(req, {
        params: Promise.resolve({ id: 'veh-002' }),
      });

      expect(res.status).toBe(400);
      const body = (await res.json()) as ApiErrorEnvelope;
      expect(body.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);
      expect(body.error.correlationId).toBeTruthy();
    });

    it('returns 404 NOT_FOUND for unknown vehicle id', async () => {
      const correlationId = 'corr-missing-veh';
      const req = new Request('http://localhost/api/v1/vehicles/veh-999/action', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          [CORRELATION_ID_HEADER]: correlationId,
        },
        body: JSON.stringify({ actionStatus: 'AUCTION_SCHEDULED' }),
      });

      const res = await patchVehicleAction(req, {
        params: Promise.resolve({ id: 'veh-999' }),
      });

      expect(res.status).toBe(404);
      const body = (await res.json()) as ApiErrorEnvelope;
      expect(body.error.code).toBe(ERROR_CODES.NOT_FOUND);
      expect(body.error.correlationId).toBe(correlationId);
    });

    it('returns 503 STORE_READ_ONLY when filesystem writes fail with EROFS', async () => {
      const correlationId = 'corr-ro-store';
      const erofsError = Object.assign(new Error('read-only file system'), {
        code: 'EROFS',
      });
      vi.spyOn(fs, 'writeFile').mockRejectedValue(erofsError);

      const req = new Request('http://localhost/api/v1/vehicles/veh-002/action', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          [CORRELATION_ID_HEADER]: correlationId,
        },
        body: JSON.stringify({ actionStatus: 'PRICE_REDUCTION_PLANNED' }),
      });

      const res = await patchVehicleAction(req, {
        params: Promise.resolve({ id: 'veh-002' }),
      });

      expect(res.status).toBe(503);
      expect(res.headers.get(CORRELATION_ID_HEADER)).toBe(correlationId);

      const body = (await res.json()) as ApiErrorEnvelope;
      expect(body.error.code).toBe(ERROR_CODES.STORE_READ_ONLY);
      expect(body.error.correlationId).toBe(correlationId);
    });
  });
});
