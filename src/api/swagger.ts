import swaggerJsdoc from 'swagger-jsdoc';

/**
 * Swagger/OpenAPI configuration for Flash-Learn API
 */
const options: swaggerJsdoc.Options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Flash-Learn API',
      version: '1.0.0',
      description: `
        Flash-Learn REST API for converting links and documents into structured notes and Anki flashcards.

        ## Features
        - Process URLs, YouTube videos, and PDF files
        - Generate structured notes and flashcards
        - Integrate with Notion
        - Multiple LLM providers (OpenAI, Gemini, Anthropic, Ollama)
        - Caching and configuration management

        ## Authentication
        Most endpoints require an API key. Include it in the \`X-API-Key\` header.

        ## Rate Limiting
        API requests are rate-limited to 100 requests per 15 minutes per API key.
      `,
      contact: {
        name: 'Flash-Learn',
        url: 'https://github.com/your-org/flash-learn',
      },
      license: {
        name: 'ISC',
        url: 'https://opensource.org/licenses/ISC',
      },
    },
    servers: [
      {
        url: 'http://localhost:3000',
        description: 'Development server',
      },
      {
        url: 'https://api.flash-learn.com',
        description: 'Production server',
      },
    ],
    components: {
      securitySchemes: {
        ApiKeyAuth: {
          type: 'apiKey',
          in: 'header',
          name: 'X-API-Key',
          description: 'API key for authentication',
        },
      },
      schemas: {
        Error: {
          type: 'object',
          properties: {
            error: {
              type: 'string',
              description: 'Error type',
            },
            message: {
              type: 'string',
              description: 'Error message',
            },
            details: {
              type: 'object',
              description: 'Additional error details',
            },
          },
        },
        ProcessRequest: {
          type: 'object',
          required: ['input'],
          properties: {
            input: {
              type: 'string',
              description: 'URL, YouTube link, or PDF file path to process',
              example: 'https://example.com/article',
            },
            skipNotion: {
              type: 'boolean',
              description: 'Skip Notion integration',
              default: false,
            },
            config: {
              type: 'object',
              description: 'Override configuration for this request',
              properties: {
                flashcardDensity: {
                  type: 'string',
                  enum: ['low', 'medium', 'high'],
                },
                noteLength: {
                  type: 'string',
                  enum: ['brief', 'standard', 'detailed'],
                },
              },
            },
          },
        },
        ProcessResponse: {
          type: 'object',
          properties: {
            success: {
              type: 'boolean',
            },
            jobId: {
              type: 'string',
              description: 'Job ID for tracking async processing',
            },
            status: {
              type: 'string',
              enum: ['queued', 'processing', 'completed', 'failed'],
            },
            notes: {
              type: 'object',
              description: 'Structured notes (available when completed)',
            },
            flashcards: {
              type: 'array',
              description: 'Generated flashcards (available when completed)',
            },
          },
        },
        Config: {
          type: 'object',
          properties: {
            flashcardDensity: {
              type: 'string',
              enum: ['low', 'medium', 'high'],
            },
            noteLength: {
              type: 'string',
              enum: ['brief', 'standard', 'detailed'],
            },
            enableLLM: {
              type: 'boolean',
            },
            llmProvider: {
              type: 'string',
              enum: ['openai', 'gemini', 'anthropic', 'ollama'],
            },
            cacheDurationHours: {
              type: 'number',
            },
          },
        },
        CacheStats: {
          type: 'object',
          properties: {
            totalEntries: {
              type: 'number',
            },
            expiredEntries: {
              type: 'number',
            },
            totalSize: {
              type: 'number',
              description: 'Total size in bytes',
            },
          },
        },
        Health: {
          type: 'object',
          properties: {
            status: {
              type: 'string',
              enum: ['healthy', 'degraded', 'unhealthy'],
            },
            timestamp: {
              type: 'string',
              format: 'date-time',
            },
            uptime: {
              type: 'number',
              description: 'Uptime in seconds',
            },
            services: {
              type: 'object',
              properties: {
                database: {
                  type: 'boolean',
                },
                llm: {
                  type: 'boolean',
                },
                notion: {
                  type: 'boolean',
                },
              },
            },
          },
        },
      },
    },
    security: [
      {
        ApiKeyAuth: [],
      },
    ],
    tags: [
      {
        name: 'Process',
        description: 'Content processing endpoints',
      },
      {
        name: 'Config',
        description: 'Configuration management',
      },
      {
        name: 'Cache',
        description: 'Cache operations',
      },
      {
        name: 'Health',
        description: 'Health and status checks',
      },
    ],
  },
  apis: ['./src/api/routes/*.ts'], // Path to API route files
};

export const swaggerSpec = swaggerJsdoc(options);
