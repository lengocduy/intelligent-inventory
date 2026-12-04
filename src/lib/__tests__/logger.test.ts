import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { logger } from '@/lib/logger';

describe('logger', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('emits structured JSON with required observability fields', () => {
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});

    logger.info({
      event: 'client.vehicles.fetched',
      correlationId: 'corr-123',
      durationMs: 42,
      metadata: {
        returnedCount: 20,
        agingOnly: true,
      },
    });

    expect(infoSpy).toHaveBeenCalledTimes(1);
    const parsed = JSON.parse(infoSpy.mock.calls[0][0] as string) as Record<
      string,
      unknown
    >;

    expect(parsed.level).toBe('info');
    expect(parsed.service).toBe('intelligent-inventory');
    expect(parsed.env).toBe('test');
    expect(parsed.event).toBe('client.vehicles.fetched');
    expect(parsed.correlationId).toBe('corr-123');
    expect(parsed.durationMs).toBe(42);
    expect(typeof parsed.timestamp).toBe('string');
    expect(Number.isNaN(Date.parse(parsed.timestamp as string))).toBe(false);
    expect(parsed.metadata).toEqual({
      returnedCount: 20,
      agingOnly: true,
    });
  });

  it('routes log levels to matching console methods', () => {
    const debugSpy = vi.spyOn(console, 'debug').mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    logger.debug({ event: 'test.debug' });
    logger.warn({ event: 'test.warn' });
    logger.error({ event: 'test.error' });

    expect(debugSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(JSON.parse(debugSpy.mock.calls[0][0] as string).level).toBe('debug');
    expect(JSON.parse(warnSpy.mock.calls[0][0] as string).level).toBe('warn');
    expect(JSON.parse(errorSpy.mock.calls[0][0] as string).level).toBe('error');
  });

  it('never emits free-text manager notes or sensitive metadata keys', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const secretNote = 'Manager private note: drop price by $1,500';

    logger.warn({
      event: 'client.vehicle_action.updated',
      correlationId: 'corr-redact-1',
      metadata: {
        vehicleId: 'veh-002',
        note: secretNote,
        notes: secretNote,
        Note: secretNote,
        freeText: secretNote,
        managerNote: secretNote,
        password: 'super-secret-password',
        token: 'bearer-token-xyz',
        secret: 'api-secret',
        hasNote: true,
        noteLength: secretNote.length,
      },
    });

    expect(warnSpy).toHaveBeenCalledTimes(1);
    const serialized = warnSpy.mock.calls[0][0] as string;
    expect(serialized).not.toContain(secretNote);
    expect(serialized).not.toContain('super-secret-password');
    expect(serialized).not.toContain('bearer-token-xyz');
    expect(serialized).not.toContain('api-secret');

    const parsed = JSON.parse(serialized) as {
      metadata: Record<string, unknown>;
    };
    expect(parsed.metadata).toEqual({
      vehicleId: 'veh-002',
      hasNote: true,
      noteLength: secretNote.length,
    });
  });
});
