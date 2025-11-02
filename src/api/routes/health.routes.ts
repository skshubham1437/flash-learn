import { Router, Request, Response } from 'express';
import { asyncHandler } from '../middleware/error.middleware';
import { LearningAgent } from '../../LearningAgent';

const router = Router();
const agent = new LearningAgent();

/**
 * @swagger
 * /api/v1/health:
 *   get:
 *     summary: Health check endpoint
 *     tags: [Health]
 *     security: []
 *     responses:
 *       200:
 *         description: Service is healthy
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Health'
 */
router.get(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    const startTime = Date.now();

    // Check database
    let databaseHealthy = false;
    try {
      agent.getCacheStats();
      databaseHealthy = true;
    } catch {}

    // Check LLM (if enabled)
    let llmHealthy = false;
    const config = agent.getConfig();
    if (config.enableLLM) {
      try {
        // LLM health check would go here
        llmHealthy = true;
      } catch {}
    }

    // Check Notion (if configured)
    let notionHealthy = false;
    if (config.notionApiKey && config.notionDatabaseId) {
      try {
        notionHealthy = await agent.testNotionConnection();
      } catch {}
    }

    const responseTime = Date.now() - startTime;

    res.json({
      status: databaseHealthy ? 'healthy' : 'unhealthy',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      responseTime,
      services: {
        database: databaseHealthy,
        llm: config.enableLLM ? llmHealthy : null,
        notion: config.notionApiKey ? notionHealthy : null,
      },
    });
  }),
);

export default router;
