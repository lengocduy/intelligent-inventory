export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export type LogMetadataValue = string | number | boolean | null | undefined;
export type LogMetadata = Record<string, LogMetadataValue>;

export interface LogContext {
  event: string;
  correlationId?: string;
  durationMs?: number;
  metadata?: LogMetadata;
}

export interface StructuredLogEntry {
  level: LogLevel;
  timestamp: string;
  service: string;
  env: string;
  event: string;
  correlationId?: string;
  durationMs?: number;
  metadata?: Record<string, string | number | boolean | null>;
}

const SERVICE_NAME = 'intelligent-inventory';
const BLOCKED_METADATA_KEYS = new Set([
  'note',
  'notes',
  'freetext',
  'managernote',
  'password',
  'token',
  'secret',
]);

function sanitizeMetadata(
  metadata?: LogMetadata,
): Record<string, string | number | boolean | null> | undefined {
  if (!metadata) {
    return undefined;
  }

  const sanitized: Record<string, string | number | boolean | null> = {};
  for (const [key, value] of Object.entries(metadata)) {
    if (value === undefined || BLOCKED_METADATA_KEYS.has(key.toLowerCase())) {
      continue;
    }
    sanitized[key] = value;
  }

  return Object.keys(sanitized).length > 0 ? sanitized : undefined;
}

function emit(level: LogLevel, context: LogContext): void {
  const entry: StructuredLogEntry = {
    level,
    timestamp: new Date().toISOString(),
    service: SERVICE_NAME,
    env: process.env.NODE_ENV ?? 'development',
    event: context.event,
    ...(context.correlationId ? { correlationId: context.correlationId } : {}),
    ...(context.durationMs !== undefined ? { durationMs: context.durationMs } : {}),
  };

  const sanitizedMetadata = sanitizeMetadata(context.metadata);
  if (sanitizedMetadata) {
    entry.metadata = sanitizedMetadata;
  }

  const serialized = JSON.stringify(entry);

  switch (level) {
    case 'error':
      console.error(serialized);
      break;
    case 'warn':
      console.warn(serialized);
      break;
    case 'debug':
      console.debug(serialized);
      break;
    case 'info':
    default:
      console.info(serialized);
      break;
  }
}

export const logger = {
  debug: (context: LogContext): void => emit('debug', context),
  info: (context: LogContext): void => emit('info', context),
  warn: (context: LogContext): void => emit('warn', context),
  error: (context: LogContext): void => emit('error', context),
};
