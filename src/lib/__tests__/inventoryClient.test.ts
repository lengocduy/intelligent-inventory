import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CORRELATION_ID_HEADER, ERROR_CODES, TRACEPARENT_HEADER } from '@/lib/constants';
import {
  clearInventoryClientCache,
  fetchVehicles,
  InventoryApiError,
  READ_ONLY_ACTIONS_STORAGE_KEY,
  READ_ONLY_VEHICLES_STORAGE_KEY,
  updateVehicleAction,
} from '@/lib/inventoryClient';
import { logger } from '@/lib/logger';
import type { Vehicle } from '@/types';

const SAMPLE_VEHICLE: Vehicle = {
  id: 'veh-002',
  vin: '1FTFW1E84MFA00002',
  stockNumber: 'STK-1002',
  make: 'Ford',
  model: 'F-150',
  year: 2024,
  price: 45900,
  arrivedAt: '2026-08-01T00:00:00.000Z',
  daysInInventory: 105,
  currentAction: null,
  actionHistory: [],
};

const TRACEPARENT_REGEX = /^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/;

describe('inventoryClient', () => {
  const originalBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL;

  beforeEach(() => {
    vi.restoreAllMocks();
    clearInventoryClientCache();
    localStorage.clear();
    delete process.env.NEXT_PUBLIC_API_BASE_URL;
  });

  afterEach(() => {
    if (originalBaseUrl === undefined) {
      delete process.env.NEXT_PUBLIC_API_BASE_URL;
    } else {
      process.env.NEXT_PUBLIC_API_BASE_URL = originalBaseUrl;
    }
    vi.restoreAllMocks();
  });

  describe('header injection & base URL', () => {
    it('attaches X-Correlation-ID and W3C traceparent headers on same-origin GET', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ items: [SAMPLE_VEHICLE], total: 1 }),
          {
            status: 200,
            headers: {
              'Content-Type': 'application/json',
              [CORRELATION_ID_HEADER]: 'server-corr-001',
            },
          },
        ),
      );
      vi.stubGlobal('fetch', fetchMock);
      vi.spyOn(logger, 'info').mockImplementation(() => {});

      const result = await fetchVehicles({
        make: 'Ford',
        agingOnly: true,
      });

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('/api/v1/vehicles?make=Ford&agingOnly=true');
      const headers = init.headers as Record<string, string>;
      expect(headers[CORRELATION_ID_HEADER]).toBeTruthy();
      expect(headers[TRACEPARENT_HEADER]).toMatch(TRACEPARENT_REGEX);

      expect(result.items).toEqual([SAMPLE_VEHICLE]);
      expect(result.total).toBe(1);
      expect(result.correlationId).toBe('server-corr-001');
      expect(result.readOnlyFallback).toBe(false);
      expect(localStorage.getItem(READ_ONLY_VEHICLES_STORAGE_KEY)).toBeNull();
    });

    it('uses NEXT_PUBLIC_API_BASE_URL without trailing slash when configured', async () => {
      process.env.NEXT_PUBLIC_API_BASE_URL = 'https://api.example.com/';
      const fetchMock = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ items: [], total: 0 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
      vi.stubGlobal('fetch', fetchMock);
      vi.spyOn(logger, 'info').mockImplementation(() => {});

      await fetchVehicles();

      const [url] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('https://api.example.com/api/v1/vehicles');
    });

    it('attaches trace headers on PATCH and never logs free-text manager notes', async () => {
      const updatedVehicle: Vehicle = {
        ...SAMPLE_VEHICLE,
        currentAction: {
          status: 'PRICE_REDUCTION_PLANNED',
          note: 'Drop $1,000 before weekend sale',
          updatedAt: '2026-12-04T09:00:00.000Z',
        },
        actionHistory: [
          {
            status: 'PRICE_REDUCTION_PLANNED',
            note: 'Drop $1,000 before weekend sale',
            updatedAt: '2026-12-04T09:00:00.000Z',
          },
        ],
      };

      const fetchMock = vi.fn().mockResolvedValue(
        new Response(JSON.stringify(updatedVehicle), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
      vi.stubGlobal('fetch', fetchMock);
      const loggerInfoSpy = vi.spyOn(logger, 'info').mockImplementation(() => {});

      const result = await updateVehicleAction('veh-002', {
        actionStatus: 'PRICE_REDUCTION_PLANNED',
        note: '  Drop $1,000 before weekend sale  ',
      });

      expect(result.vehicle).toEqual(updatedVehicle);
      expect(result.readOnlyFallback).toBe(false);

      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('/api/v1/vehicles/veh-002/action');
      expect(init.method).toBe('PATCH');
      const headers = init.headers as Record<string, string>;
      expect(headers[CORRELATION_ID_HEADER]).toBeTruthy();
      expect(headers[TRACEPARENT_HEADER]).toMatch(TRACEPARENT_REGEX);

      expect(loggerInfoSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          event: 'client.vehicle_action.updated',
          metadata: expect.objectContaining({
            vehicleId: 'veh-002',
            actionStatus: 'PRICE_REDUCTION_PLANNED',
            hasNote: true,
          }),
        }),
      );
      expect(JSON.stringify(loggerInfoSpy.mock.calls[0][0])).not.toContain(
        'Drop $1,000',
      );
    });
  });

  describe('error normalization and categorization', () => {
    it('normalizes 400 API error envelopes as validation errors without touching localStorage', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: {
              code: ERROR_CODES.VALIDATION_ERROR,
              message: 'Note must be 500 characters or fewer.',
              correlationId: 'corr-val-400',
            },
          }),
          { status: 400, headers: { 'Content-Type': 'application/json' } },
        ),
      );
      vi.stubGlobal('fetch', fetchMock);
      const warnSpy = vi.spyOn(logger, 'warn').mockImplementation(() => {});

      await expect(
        updateVehicleAction('veh-002', {
          actionStatus: 'AUCTION_SCHEDULED',
          note: 'x'.repeat(501),
        }),
      ).rejects.toMatchObject({
        name: 'InventoryApiError',
        category: 'validation',
        code: ERROR_CODES.VALIDATION_ERROR,
        status: 400,
        correlationId: 'corr-val-400',
        message: 'Note must be 500 characters or fewer.',
      });

      expect(warnSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          event: 'client.vehicle_action.update_failed',
          correlationId: 'corr-val-400',
          metadata: expect.objectContaining({
            category: 'validation',
            status: 400,
            code: ERROR_CODES.VALIDATION_ERROR,
            vehicleId: 'veh-002',
          }),
        }),
      );
      expect(localStorage.getItem(READ_ONLY_ACTIONS_STORAGE_KEY)).toBeNull();
    });

    it('normalizes 500 responses as server errors', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: {
              code: ERROR_CODES.INTERNAL_ERROR,
              message: 'Failed to load vehicle inventory.',
              correlationId: 'corr-srv-500',
            },
          }),
          { status: 500, headers: { 'Content-Type': 'application/json' } },
        ),
      );
      vi.stubGlobal('fetch', fetchMock);
      const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => {});

      await expect(fetchVehicles()).rejects.toMatchObject({
        name: 'InventoryApiError',
        category: 'server',
        code: ERROR_CODES.INTERNAL_ERROR,
        status: 500,
        correlationId: 'corr-srv-500',
      });

      expect(errorSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          event: 'client.vehicles.fetch_failed',
          correlationId: 'corr-srv-500',
          metadata: expect.objectContaining({
            category: 'server',
            status: 500,
            code: ERROR_CODES.INTERNAL_ERROR,
          }),
        }),
      );
    });

    it('categorizes fetch rejections as network errors', async () => {
      const fetchMock = vi
        .fn()
        .mockRejectedValue(new TypeError('Failed to fetch'));
      vi.stubGlobal('fetch', fetchMock);
      const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => {});

      let caught: unknown;
      try {
        await fetchVehicles();
      } catch (err) {
        caught = err;
      }

      expect(caught).toBeInstanceOf(InventoryApiError);
      expect(caught).toMatchObject({
        category: 'network',
        code: 'NETWORK_ERROR',
        status: 0,
        message: 'Failed to fetch',
      });
      expect(errorSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          event: 'client.vehicles.fetch_failed',
          metadata: expect.objectContaining({
            category: 'network',
            status: 0,
            code: 'NETWORK_ERROR',
          }),
        }),
      );
    });
  });

  describe('STORE_READ_ONLY localStorage fallback (ADR-02)', () => {
    it('falls back to localStorage ONLY on 503 STORE_READ_ONLY and merges with cached vehicles', async () => {
      vi.spyOn(logger, 'info').mockImplementation(() => {});
      const warnSpy = vi.spyOn(logger, 'warn').mockImplementation(() => {});

      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({ items: [SAMPLE_VEHICLE], total: 1 }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              error: {
                code: ERROR_CODES.STORE_READ_ONLY,
                message: 'Filesystem is read-only.',
                correlationId: 'corr-ro-503',
              },
            }),
            { status: 503, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      vi.stubGlobal('fetch', fetchMock);

      await fetchVehicles();
      const result = await updateVehicleAction('veh-002', {
        actionStatus: 'TRANSFER_REQUESTED',
        note: 'Move to North lot',
      });

      expect(result.readOnlyFallback).toBe(true);
      expect(result.correlationId).toBe('corr-ro-503');
      expect(result.vehicle.id).toBe('veh-002');
      expect(result.vehicle.make).toBe('Ford');
      expect(result.vehicle.currentAction?.status).toBe('TRANSFER_REQUESTED');
      expect(result.vehicle.currentAction?.note).toBe('Move to North lot');
      expect(result.vehicle.actionHistory).toHaveLength(1);

      const storedActionsRaw = localStorage.getItem(READ_ONLY_ACTIONS_STORAGE_KEY);
      expect(storedActionsRaw).not.toBeNull();
      expect(storedActionsRaw).toContain('TRANSFER_REQUESTED');

      expect(warnSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          event: 'client.vehicle_action.readonly_fallback',
          correlationId: 'corr-ro-503',
          metadata: expect.objectContaining({
            vehicleId: 'veh-002',
            status: 503,
            code: ERROR_CODES.STORE_READ_ONLY,
          }),
        }),
      );
    });

    it('reads fallback vehicles and actions on GET 503 STORE_READ_ONLY', async () => {
      vi.spyOn(logger, 'warn').mockImplementation(() => {});
      localStorage.setItem(
        READ_ONLY_VEHICLES_STORAGE_KEY,
        JSON.stringify([SAMPLE_VEHICLE]),
      );
      localStorage.setItem(
        READ_ONLY_ACTIONS_STORAGE_KEY,
        JSON.stringify({
          'veh-002': {
            currentAction: {
              status: 'MARKETING_BOOST',
              note: 'Feature on homepage',
              updatedAt: '2026-12-04T09:10:00.000Z',
            },
            actionHistory: [
              {
                status: 'MARKETING_BOOST',
                note: 'Feature on homepage',
                updatedAt: '2026-12-04T09:10:00.000Z',
              },
            ],
          },
        }),
      );

      const fetchMock = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: {
              code: ERROR_CODES.STORE_READ_ONLY,
              message: 'Filesystem is read-only.',
              correlationId: 'corr-get-ro-503',
            },
          }),
          { status: 503, headers: { 'Content-Type': 'application/json' } },
        ),
      );
      vi.stubGlobal('fetch', fetchMock);

      const result = await fetchVehicles();

      expect(result.readOnlyFallback).toBe(true);
      expect(result.correlationId).toBe('corr-get-ro-503');
      expect(result.total).toBe(1);
      expect(result.items[0].currentAction?.status).toBe('MARKETING_BOOST');
    });

    it('does NOT fall back to localStorage on 503 with a different error code', async () => {
      vi.spyOn(logger, 'error').mockImplementation(() => {});
      const fetchMock = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: {
              code: 'SERVICE_UNAVAILABLE',
              message: 'Upstream busy.',
              correlationId: 'corr-503-other',
            },
          }),
          { status: 503, headers: { 'Content-Type': 'application/json' } },
        ),
      );
      vi.stubGlobal('fetch', fetchMock);

      await expect(
        updateVehicleAction('veh-002', { actionStatus: 'NO_ACTION_NEEDED' }),
      ).rejects.toMatchObject({
        category: 'server',
        code: 'SERVICE_UNAVAILABLE',
        status: 503,
      });

      expect(localStorage.getItem(READ_ONLY_ACTIONS_STORAGE_KEY)).toBeNull();
    });
  });
});
