import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { CORRELATION_ID_HEADER, TRACEPARENT_HEADER } from '@/lib/constants';
import type { ApiErrorEnvelope } from '@/types';

export interface RequestTraceContext {
  correlationId: string;
  traceparent: string | null;
}

export function extractTraceContext(request: Request): RequestTraceContext {
  const incomingCorrelationId = request.headers.get(CORRELATION_ID_HEADER)?.trim();
  const correlationId = incomingCorrelationId || randomUUID();
  const incomingTraceparent = request.headers.get(TRACEPARENT_HEADER)?.trim();

  return {
    correlationId,
    traceparent: incomingTraceparent || null,
  };
}

export function buildTraceHeaders(trace: RequestTraceContext): Headers {
  const headers = new Headers();
  headers.set(CORRELATION_ID_HEADER, trace.correlationId);
  if (trace.traceparent) {
    headers.set(TRACEPARENT_HEADER, trace.traceparent);
  }
  return headers;
}

export function createErrorResponse(
  status: number,
  code: string,
  message: string,
  trace: RequestTraceContext,
): NextResponse<ApiErrorEnvelope> {
  return NextResponse.json(
    {
      error: {
        code,
        message,
        correlationId: trace.correlationId,
      },
    },
    {
      status,
      headers: buildTraceHeaders(trace),
    },
  );
}
