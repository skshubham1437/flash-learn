import { Request, Response, NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import { createLogger } from '../../utils/logger';

const logger = createLogger({ component: 'AuthMiddleware' });

/**
 * API key authentication middleware.
 *
 * Validates the X-API-Key header against configured API keys.
 */
export function authenticateApiKey(req: Request, res: Response, next: NextFunction): void {
  const apiKey = req.header('X-API-Key');

  if (!apiKey) {
    res.status(401).json({
      error: 'Unauthorized',
      message: 'API key is required. Include it in the X-API-Key header.',
    });
    return;
  }

  // Get valid API keys from environment
  const validApiKeys = (process.env.API_KEYS || '').split(',').filter(Boolean);

  if (validApiKeys.length === 0) {
    logger.warn('No API keys configured. Set API_KEYS environment variable.');
    // Allow request if no keys are configured (development mode)
    if (process.env.NODE_ENV === 'development') {
      next();
      return;
    }
  }

  if (!validApiKeys.includes(apiKey)) {
    logger.warn({ apiKey: apiKey.substring(0, 10) + '...' }, 'Invalid API key attempt');
    res.status(401).json({
      error: 'Unauthorized',
      message: 'Invalid API key',
    });
    return;
  }

  // API key is valid
  logger.debug({ apiKey: apiKey.substring(0, 10) + '...' }, 'API key validated');
  next();
}

/**
 * Rate limiting middleware.
 *
 * Limits requests to 100 per 15 minutes per IP address.
 */
export const rateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: parseInt(process.env.API_RATE_LIMIT || '100', 10), // Limit each IP to 100 requests per windowMs
  message: {
    error: 'Too Many Requests',
    message: 'Rate limit exceeded. Please try again later.',
  },
  standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
  legacyHeaders: false, // Disable the `X-RateLimit-*` headers
  handler: (req, res) => {
    logger.warn(
      {
        ip: req.ip,
        url: req.url,
      },
      'Rate limit exceeded',
    );
    res.status(429).json({
      error: 'Too Many Requests',
      message: 'Rate limit exceeded. Please try again later.',
    });
  },
});

/**
 * Optional authentication middleware.
 * Validates API key if provided, but allows requests without it.
 */
export function optionalAuth(req: Request, res: Response, next: NextFunction): void {
  const apiKey = req.header('X-API-Key');

  if (!apiKey) {
    // No API key provided, continue without authentication
    next();
    return;
  }

  // API key provided, validate it
  authenticateApiKey(req, res, next);
}
