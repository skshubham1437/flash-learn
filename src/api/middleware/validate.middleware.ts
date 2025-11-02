import { Request, Response, NextFunction } from 'express';
import Joi from 'joi';

/**
 * Validation middleware factory.
 *
 * Creates Express middleware that validates request data against a Joi schema.
 *
 * @param schema - Joi validation schema
 * @param property - Request property to validate ('body', 'query', 'params')
 * @returns Express middleware function
 *
 * @example
 * ```typescript
 * const schema = Joi.object({
 *   input: Joi.string().required(),
 *   skipNotion: Joi.boolean()
 * });
 *
 * router.post('/process', validate(schema, 'body'), processController);
 * ```
 */
export function validate(schema: Joi.ObjectSchema, property: 'body' | 'query' | 'params' = 'body') {
  return (req: Request, res: Response, next: NextFunction) => {
    const { error, value } = schema.validate(req[property], {
      abortEarly: false, // Return all errors, not just the first one
      stripUnknown: true, // Remove unknown properties
    });

    if (error) {
      const details = error.details.map(detail => ({
        field: detail.path.join('.'),
        message: detail.message,
      }));

      res.status(400).json({
        error: 'Validation Error',
        message: 'Invalid request data',
        details,
      });
      return;
    }

    // Replace request property with validated value (with defaults applied)
    req[property] = value;
    next();
  };
}
