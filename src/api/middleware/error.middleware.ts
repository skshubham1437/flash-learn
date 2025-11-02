import { Request, Response, NextFunction } from 'express';
import { createLogger } from '../../utils/logger';

const logger = createLogger({ component: 'ErrorMiddleware' });

/**
 * Global error handling middleware for Express.
 *
 * Catches all errors and returns standardized error responses.
 */
export function errorHandler(err: any, req: Request, res: Response, next: NextFunction): void {
  // Log the error
  logger.error(
    {
      err,
      method: req.method,
      url: req.url,
      body: req.body,
      query: req.query,
    },
    'Request error',
  );

  // Determine status code
  const statusCode = err.statusCode || err.status || 500;

  // Build error response
  const errorResponse: any = {
    error: err.name || 'Error',
    message: err.message || 'Internal server error',
  };

  // Add stack trace in development
  if (process.env.NODE_ENV === 'development') {
    errorResponse.stack = err.stack;
  }

  // Add validation errors if present (Joi)
  if (err.details) {
    errorResponse.details = err.details;
  }

  res.status(statusCode).json(errorResponse);
}

/**
 * Async handler wrapper to catch errors in async route handlers.
 *
 * @example
 * ```typescript
 * router.get('/data', asyncHandler(async (req, res) => {
 *   const data = await fetchData();
 *   res.json(data);
 * }));
 * ```
 */
export function asyncHandler(fn: Function) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
