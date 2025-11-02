import { Router, Request, Response } from 'express';
import { asyncHandler } from '../middleware/error.middleware';
import { authenticateApiKey } from '../middleware/auth.middleware';
import { LearningAgent } from '../../LearningAgent';

const router = Router();
const agent = new LearningAgent();

// Apply authentication
router.use(authenticateApiKey);

/**
 * @swagger
 * /api/v1/cache/stats:
 *   get:
 *     summary: Get cache statistics
 *     tags: [Cache]
 *     responses:
 *       200:
 *         description: Cache statistics
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/CacheStats'
 */
router.get(
  '/stats',
  asyncHandler(async (req: Request, res: Response) => {
    const stats = agent.getCacheStats();
    res.json(stats);
  }),
);

/**
 * @swagger
 * /api/v1/cache:
 *   delete:
 *     summary: Clear all cache
 *     tags: [Cache]
 *     responses:
 *       200:
 *         description: Cache cleared
 */
router.delete(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    const cleared = agent.clearCache();
    res.json({ success: true, cleared });
  }),
);

/**
 * @swagger
 * /api/v1/cache/expired:
 *   delete:
 *     summary: Clear expired cache
 *     tags: [Cache]
 *     responses:
 *       200:
 *         description: Expired cache cleared
 */
router.delete(
  '/expired',
  asyncHandler(async (req: Request, res: Response) => {
    const cleared = agent.clearExpiredCache();
    res.json({ success: true, cleared });
  }),
);

export default router;
