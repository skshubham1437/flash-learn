import { Router, Request, Response } from 'express';
import Joi from 'joi';
import { asyncHandler } from '../middleware/error.middleware';
import { authenticateApiKey } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { LearningAgent } from '../../LearningAgent';

const router = Router();
const agent = new LearningAgent();

// Apply authentication
router.use(authenticateApiKey);

const configSchema = Joi.object({
  flashcardDensity: Joi.string().valid('low', 'medium', 'high'),
  noteLength: Joi.string().valid('brief', 'standard', 'detailed'),
  enableLLM: Joi.boolean(),
  llmProvider: Joi.string().valid('openai', 'gemini', 'anthropic', 'ollama'),
  cacheDurationHours: Joi.number().min(1).max(720),
});

/**
 * @swagger
 * /api/v1/config:
 *   get:
 *     summary: Get current configuration
 *     tags: [Config]
 *     responses:
 *       200:
 *         description: Current configuration
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Config'
 */
router.get(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    const config = agent.getConfig();
    // Remove sensitive data
    const { openaiApiKey, geminiApiKey, anthropicApiKey, notionApiKey, ...safeConfig } = config;
    res.json({
      ...safeConfig,
      hasOpenAIKey: !!openaiApiKey,
      hasGeminiKey: !!geminiApiKey,
      hasAnthropicKey: !!anthropicApiKey,
      hasNotionKey: !!notionApiKey,
    });
  }),
);

/**
 * @swagger
 * /api/v1/config:
 *   put:
 *     summary: Update configuration
 *     tags: [Config]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/Config'
 *     responses:
 *       200:
 *         description: Configuration updated
 */
router.put(
  '/',
  validate(configSchema, 'body'),
  asyncHandler(async (req: Request, res: Response) => {
    agent.updateConfig(req.body);
    res.json({ success: true, message: 'Configuration updated' });
  }),
);

export default router;
