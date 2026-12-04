import { NextResponse } from 'next/server';
import { filterVehicles } from '@/domain/inventoryRules';
import { DEFAULT_FILTERS, ERROR_CODES } from '@/lib/constants';
import { logger } from '@/lib/logger';
import { readVehicles } from '@/server/inventoryStore';
import {
  buildTraceHeaders,
  createErrorResponse,
  extractTraceContext,
} from '@/server/routeHelpers';
import type { ApiErrorEnvelope, VehiclesResponse } from '@/types';

export async function GET(
  request: Request,
): Promise<NextResponse<VehiclesResponse | ApiErrorEnvelope>> {
  const startedAt = Date.now();
  const trace = extractTraceContext(request);

  try {
    const vehicles = await readVehicles();
    const url = new URL(request.url);
    const make = url.searchParams.get('make') ?? DEFAULT_FILTERS.make;
    const model = url.searchParams.get('model') ?? DEFAULT_FILTERS.model;
    const agingOnlyParam = url.searchParams.get('agingOnly')?.toLowerCase();
    const agingOnly = agingOnlyParam === 'true' || agingOnlyParam === '1';

    const items = filterVehicles(vehicles, {
      make,
      model,
      ageBracket: 'all',
      agingOnly,
    });

    logger.info({
      event: 'api.vehicles.fetched',
      correlationId: trace.correlationId,
      durationMs: Date.now() - startedAt,
      metadata: {
        totalStock: vehicles.length,
        returnedCount: items.length,
        agingOnly,
        hasMakeFilter: make.trim() !== '',
        hasModelFilter: model.trim() !== '',
      },
    });

    return NextResponse.json(
      {
        items,
        total: items.length,
      },
      {
        status: 200,
        headers: buildTraceHeaders(trace),
      },
    );
  } catch (error) {
    logger.error({
      event: 'api.vehicles.fetch_failed',
      correlationId: trace.correlationId,
      durationMs: Date.now() - startedAt,
      metadata: {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      },
    });

    return createErrorResponse(
      500,
      ERROR_CODES.INTERNAL_ERROR,
      'Failed to load vehicle inventory.',
      trace,
    );
  }
}
