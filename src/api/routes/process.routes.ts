import { Router, Request, Response } from 'express';
import Joi from 'joi';
import { asyncHandler } from '../middleware/error.middleware';
import { authenticateApiKey, rateLimiter } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { ProcessController } from '../controllers/ProcessController';

const router = Router();
const controller = new ProcessController();

// Apply authentication and rate limiting
router.use(authenticateApiKey);
router.use(rateLimiter);

// Validation schemas
const processSchema = Joi.object({
  input: Joi.string().required().min(1).description('URL or file path'),
  skipNotion: Joi.boolean().default(false),
  config: Joi.object({
    flashcardDensity: Joi.string().valid('low', 'medium', 'high'),
    noteLength: Joi.string().valid('brief', 'standard', 'detailed'),
    enableLLM: Joi.boolean(),
    llmProvider: Joi.string().valid('openai', 'gemini', 'anthropic', 'ollama'),
  }).optional(),
});

/**
 * @swagger
 * /api/v1/process:
 *   post:
 *     summary: Process content (URL, YouTube, PDF)
 *     tags: [Process]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ProcessRequest'
 *     responses:
 *       200:
 *         description: Processing started
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ProcessResponse'
 *       400:
 *         description: Invalid request
 *       401:
 *         description: Unauthorized
 */
router.post(
  '/',
  validate(processSchema, 'body'),
  asyncHandler(async (req: Request, res: Response) => {
    const result = await controller.process(req.body);
    res.json(result);
  }),
);

/**
 * @swagger
 * /api/v1/process/{jobId}:
 *   get:
 *     summary: Get processing status
 *     tags: [Process]
 *     parameters:
 *       - in: path
 *         name: jobId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Job status
 *       404:
 *         description: Job not found
 */
router.get(
  '/:jobId',
  asyncHandler(async (req: Request, res: Response) => {
    const status = await controller.getStatus(req.params.jobId);
    if (!status) {
      res.status(404).json({ error: 'Not Found', message: 'Job not found' });
      return;
    }
    res.json(status);
  }),
);

export default router;
