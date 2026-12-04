import { NextResponse } from 'next/server';
import { logger } from '@/lib/logger';
import { buildTraceHeaders, extractTraceContext } from '@/server/routeHelpers';
import type { HealthResponse } from '@/types';

export async function GET(request: Request): Promise<NextResponse<HealthResponse>> {
  const startedAt = Date.now();
  const trace = extractTraceContext(request);

  const payload: HealthResponse = {
    status: 'ok',
    timestamp: new Date().toISOString(),
  };

  logger.info({
    event: 'api.health.checked',
    correlationId: trace.correlationId,
    durationMs: Date.now() - startedAt,
  });

  return NextResponse.json(payload, {
    status: 200,
    headers: buildTraceHeaders(trace),
  });
}
