import express, { Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import morgan from 'morgan';
import swaggerUi from 'swagger-ui-express';
import { createLogger } from '../utils/logger';
import { swaggerSpec } from './swagger';
import { errorHandler } from './middleware/error.middleware';

// Routes
import processRoutes from './routes/process.routes';
import configRoutes from './routes/config.routes';
import cacheRoutes from './routes/cache.routes';
import healthRoutes from './routes/health.routes';
import { register as metricsRegister } from './metrics';

const logger = createLogger({ component: 'APIServer' });

/**
 * Flash-Learn REST API Server
 *
 * Provides HTTP endpoints for:
 * - Content processing
 * - Configuration management
 * - Cache operations
 * - Health checks
 *
 * Documentation available at /api-docs
 */
export class APIServer {
  private app: Express;
  private port: number;

  constructor(port: number = 3000) {
    this.port = port;
    this.app = express();
    this.setupMiddleware();
    this.setupRoutes();
    this.setupErrorHandling();
  }

  /**
   * Configure Express middleware
   */
  private setupMiddleware(): void {
    // Security
    this.app.use(helmet());
    this.app.use(cors());

    // Compression
    this.app.use(compression());

    // Body parsing
    this.app.use(express.json({ limit: '10mb' }));
    this.app.use(express.urlencoded({ extended: true, limit: '10mb' }));

    // Logging
    this.app.use(
      morgan('combined', {
        stream: {
          write: (message: string) => {
            logger.info({ type: 'http' }, message.trim());
          },
        },
      }),
    );
  }

  /**
   * Configure API routes
   */
  private setupRoutes(): void {
    // Health check (no auth required)
    this.app.use('/api/v1/health', healthRoutes);

    // API documentation
    this.app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

    // API routes (with auth)
    this.app.use('/api/v1/process', processRoutes);
    this.app.use('/api/v1/config', configRoutes);
    this.app.use('/api/v1/cache', cacheRoutes);

    // Root endpoint
    this.app.get('/', (req, res) => {
      res.json({
        name: 'Flash-Learn API',
        version: '1.0.0',
        documentation: '/api-docs',
        endpoints: {
          process: '/api/v1/process',
          config: '/api/v1/config',
          cache: '/api/v1/cache',
          health: '/api/v1/health',
        },
      });
    });

    // Metrics endpoint for Prometheus (must be registered before the 404 handler)
    this.app.get('/metrics', async (req, res) => {
      try {
        res.set('Content-Type', metricsRegister.contentType);
        res.send(await metricsRegister.metrics());
      } catch (err) {
        logger.error({ err }, 'Failed to collect metrics');
        res.status(500).send('Failed to collect metrics');
      }
    });

    // 404 handler
    this.app.use((req, res) => {
      res.status(404).json({
        error: 'Not Found',
        message: `Route ${req.method} ${req.path} not found`,
        documentation: '/api-docs',
      });
    });
  }

  /**
   * Configure error handling
   */
  private setupErrorHandling(): void {
    this.app.use(errorHandler);
  }

  /**
   * Start the API server
   */
  async start(): Promise<void> {
    return new Promise(resolve => {
      this.app.listen(this.port, () => {
        logger.info({ port: this.port }, `API Server started on port ${this.port}`);
        logger.info(
          { url: `http://localhost:${this.port}/api-docs` },
          'API Documentation available',
        );
        resolve();
      });
    });
  }

  /**
   * Get Express app instance (for testing)
   */
  getApp(): Express {
    return this.app;
  }
}

// Start server if run directly
if (require.main === module) {
  const port = parseInt(process.env.API_PORT || '3000', 10);
  const server = new APIServer(port);

  server.start().catch(error => {
    logger.error({ err: error }, 'Failed to start API server');
    process.exit(1);
  });

  // Graceful shutdown
  process.on('SIGTERM', () => {
    logger.info('SIGTERM signal received: closing HTTP server');
    process.exit(0);
  });

  process.on('SIGINT', () => {
    logger.info('SIGINT signal received: closing HTTP server');
    process.exit(0);
  });
}
