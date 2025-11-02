import pino from 'pino';

const level = process.env.LOG_LEVEL || 'info';

export const logger = pino({
  level,
  transport: process.env.NODE_ENV !== 'production' ? { target: 'pino-pretty' } : undefined,
});

export const createChild = (bindings: Record<string, unknown>) => logger.child(bindings);

// Backwards-compatible named export used in some files
export const createLogger = (bindings: Record<string, unknown>) => logger.child(bindings);

export default logger;
