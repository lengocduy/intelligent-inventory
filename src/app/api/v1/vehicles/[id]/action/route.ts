import { NextResponse } from 'next/server';
import { ACTION_STATUSES, ERROR_CODES, MAX_NOTE_LENGTH } from '@/lib/constants';
import { logger } from '@/lib/logger';
import {
  StoreReadOnlyError,
  updateVehicleAction,
  VehicleNotFoundError,
} from '@/server/inventoryStore';
import {
  buildTraceHeaders,
  createErrorResponse,
  extractTraceContext,
} from '@/server/routeHelpers';
import type { ActionStatus, ApiErrorEnvelope, Vehicle } from '@/types';

interface RouteContext {
  params: Promise<{ id: string }>;
}

function isValidActionStatus(value: unknown): value is ActionStatus {
  return (
    typeof value === 'string' &&
    (ACTION_STATUSES as readonly string[]).includes(value)
  );
}

export async function PATCH(
  request: Request,
  context: RouteContext,
): Promise<NextResponse<Vehicle | ApiErrorEnvelope>> {
  const startedAt = Date.now();
  const trace = extractTraceContext(request);
  const { id } = await context.params;

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    logger.warn({
      event: 'api.vehicle_action.invalid_json',
      correlationId: trace.correlationId,
      durationMs: Date.now() - startedAt,
      metadata: { vehicleId: id },
    });

    return createErrorResponse(
      400,
      ERROR_CODES.VALIDATION_ERROR,
      'Request body must be valid JSON.',
      trace,
    );
  }

  if (typeof rawBody !== 'object' || rawBody === null || Array.isArray(rawBody)) {
    return createErrorResponse(
      400,
      ERROR_CODES.VALIDATION_ERROR,
      'Request body must be a JSON object.',
      trace,
    );
  }

  const body = rawBody as Record<string, unknown>;

  if (!isValidActionStatus(body.actionStatus)) {
    logger.warn({
      event: 'api.vehicle_action.validation_failed',
      correlationId: trace.correlationId,
      durationMs: Date.now() - startedAt,
      metadata: { vehicleId: id, reason: 'invalid_action_status' },
    });

    return createErrorResponse(
      400,
      ERROR_CODES.VALIDATION_ERROR,
      'Invalid or missing actionStatus.',
      trace,
    );
  }

  let trimmedNote: string | undefined;
  if (body.note !== undefined && body.note !== null) {
    if (typeof body.note !== 'string') {
      logger.warn({
        event: 'api.vehicle_action.validation_failed',
        correlationId: trace.correlationId,
        durationMs: Date.now() - startedAt,
        metadata: { vehicleId: id, reason: 'invalid_note_type' },
      });

      return createErrorResponse(
        400,
        ERROR_CODES.VALIDATION_ERROR,
        'Note must be a plain-text string.',
        trace,
      );
    }

    trimmedNote = body.note.trim();
    if (trimmedNote.length > MAX_NOTE_LENGTH) {
      logger.warn({
        event: 'api.vehicle_action.validation_failed',
        correlationId: trace.correlationId,
        durationMs: Date.now() - startedAt,
        metadata: {
          vehicleId: id,
          reason: 'note_too_long',
          noteLength: trimmedNote.length,
        },
      });

      return createErrorResponse(
        400,
        ERROR_CODES.VALIDATION_ERROR,
        `Note must be ${MAX_NOTE_LENGTH} characters or fewer.`,
        trace,
      );
    }
  }

  try {
    const updatedVehicle = await updateVehicleAction(id, {
      actionStatus: body.actionStatus,
      note: trimmedNote || undefined,
    });

    logger.info({
      event: 'api.vehicle_action.updated',
      correlationId: trace.correlationId,
      durationMs: Date.now() - startedAt,
      metadata: {
        vehicleId: id,
        actionStatus: body.actionStatus,
        hasNote: Boolean(trimmedNote),
      },
    });

    return NextResponse.json(updatedVehicle, {
      status: 200,
      headers: buildTraceHeaders(trace),
    });
  } catch (error) {
    if (error instanceof VehicleNotFoundError) {
      logger.warn({
        event: 'api.vehicle_action.not_found',
        correlationId: trace.correlationId,
        durationMs: Date.now() - startedAt,
        metadata: { vehicleId: id },
      });

      return createErrorResponse(
        404,
        ERROR_CODES.NOT_FOUND,
        error.message,
        trace,
      );
    }

    if (error instanceof StoreReadOnlyError) {
      logger.warn({
        event: 'api.vehicle_action.store_read_only',
        correlationId: trace.correlationId,
        durationMs: Date.now() - startedAt,
        metadata: { vehicleId: id },
      });

      return createErrorResponse(
        503,
        ERROR_CODES.STORE_READ_ONLY,
        error.message,
        trace,
      );
    }

    logger.error({
      event: 'api.vehicle_action.failed',
      correlationId: trace.correlationId,
      durationMs: Date.now() - startedAt,
      metadata: {
        vehicleId: id,
        errorName: error instanceof Error ? error.name : 'UnknownError',
      },
    });

    return createErrorResponse(
      500,
      ERROR_CODES.INTERNAL_ERROR,
      'Failed to persist vehicle action.',
      trace,
    );
  }
}
