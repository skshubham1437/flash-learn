import { UrlProcessor } from './processors/UrlProcessor';
import { YouTubeProcessor } from './processors/YouTubeProcessor';
import { PdfProcessor } from './processors/PdfProcessor';
import { NotesGenerator } from './generators/NotesGenerator';
import { FlashcardGenerator } from './generators/FlashcardGenerator';
import { NotionIntegrator } from './integrations/NotionIntegrator';
import { DatabaseManager } from './database';
import { defaultConfig } from './config';
import {
  ContentProcessor,
  ProcessedContent,
  StructuredNotes,
  Flashcard,
  ProcessingResult,
  AppConfig,
  NotionRecord,
} from './types';
import { ContentProcessingError } from './utils/errors';
import logger from './utils/logger';
import { processingHistogram, flashcardCounter, llmHistogram } from './api/metrics';
import { isValidUrl, isYouTubeUrl, isPdfFile } from './utils/helpers';
import { BaseLLMClient } from './llm';
import { LLMFactory, LLMProviderConfig } from './llm/LLMFactory';

/**
 * LearningAgent is the main orchestrator class for the Flash-Learn application.
 * It coordinates content processing, note generation, flashcard creation, and Notion integration.
 *
 * Features:
 * - Processes URLs, YouTube videos, and PDF files
 * - Generates structured notes and Anki-compatible flashcards
 * - Integrates with Notion for note storage
 * - Caches processed content to improve performance
 * - Supports LLM-driven flashcard generation via Ollama
 *
 * @example
 * ```typescript
 * const agent = new LearningAgent({ flashcardDensity: 'medium' });
 * const result = await agent.processInput('https://example.com/article');
 * if (result.success) {
 *   console.log(result.notes, result.flashcards);
 * }
 * ```
 */
export class LearningAgent {
  /** Array of registered content processors for different input types */
  private processors: ContentProcessor[] = [];
  /** Generator for creating structured notes from processed content */
  private notesGenerator: NotesGenerator;
  /** Generator for creating Anki-compatible flashcards */
  private flashcardGenerator: FlashcardGenerator;
  /** Integration client for Notion API */
  private notionIntegrator: NotionIntegrator;
  /** SQLite database manager for caching and configuration */
  private database: DatabaseManager;
  /** Application configuration merged from defaults, database, and provided config */
  private config: AppConfig;
  /** Optional LLM client for AI-driven flashcard generation */
  private llmClient?: BaseLLMClient;

  /**
   * Creates a new LearningAgent instance.
   *
   * @param config - Partial configuration to override defaults
   * @param dbPath - Custom path for SQLite database (defaults to ./flash-learn.db)
   */
  constructor(config?: Partial<AppConfig>, dbPath?: string) {
    this.config = { ...defaultConfig, ...config };
    this.database = new DatabaseManager(dbPath);

    const savedConfig = this.database.loadAppConfig();
    this.config = { ...this.config, ...savedConfig };

    this.processors = [new UrlProcessor(), new YouTubeProcessor(), new PdfProcessor()];

    this.notesGenerator = new NotesGenerator(this.config);

    // Initialize LLM client if enabled
    if (this.config.enableLLM) {
      this.llmClient = this.createLLMClient(this.config);
    }

    this.flashcardGenerator = new FlashcardGenerator(this.config, this.llmClient);
    this.notionIntegrator = new NotionIntegrator(this.config);
  }

  /**
   * Create LLM client based on configuration.
   * @private
   */
  private createLLMClient(config: AppConfig): BaseLLMClient {
    const providerConfig: LLMProviderConfig = {
      provider: config.llmProvider || 'ollama',
      temperature: config.llmTemperature,
      maxTokens: config.llmMaxTokens,
      timeoutMs: config.llmTimeoutMs,
    };

    switch (providerConfig.provider) {
      case 'openai':
        providerConfig.apiKey = config.openaiApiKey;
        providerConfig.model = config.openaiModel;
        break;
      case 'gemini':
        providerConfig.apiKey = config.geminiApiKey;
        providerConfig.model = config.geminiModel;
        break;
      case 'anthropic':
        providerConfig.apiKey = config.anthropicApiKey;
        providerConfig.model = config.anthropicModel;
        break;
      case 'ollama':
        providerConfig.baseUrl = config.ollamaBaseUrl;
        providerConfig.model = config.ollamaModel;
        break;
    }

    return LLMFactory.create(providerConfig);
  }

  /**
   * Processes a URL, YouTube video, or PDF file to generate structured notes and flashcards.
   *
   * The method:
   * 1. Checks cache for previously processed content
   * 2. Selects appropriate processor based on input type
   * 3. Generates structured notes and flashcards
   * 4. Optionally saves to Notion
   * 5. Caches the results for future requests
   *
   * @param input - URL, YouTube link, or PDF file to process
   * @param options - Processing options
   * @param options.skipNotion - If true, skips Notion integration
   * @returns ProcessingResult containing notes, flashcards, and status
   *
   * @example
   * ```typescript
   * const result = await agent.processInput('https://example.com/article', { skipNotion: true });
   * ```
   */
  async processInput(input: string, options?: { skipNotion?: boolean }): Promise<ProcessingResult> {
    const timerEnd = processingHistogram.startTimer();
    try {
      // Validate input early so tests expecting a specific 'empty' error receive it
      const validation = this.validateInput(input);
      if (!validation.valid) {
        return { success: false, error: validation.error };
      }
      const cachedContent = this.database.getCachedContent(input);
      let processedContent: ProcessedContent;

      if (cachedContent) {
        logger.info({ input }, 'Using cached content');
        processedContent = JSON.parse(cachedContent);
      } else {
        logger.info({ input }, 'Processing new content');
        const processor = this.findSuitableProcessor(input);
        if (!processor) {
          return {
            success: false,
            error: 'No suitable processor found for this input type',
          };
        }

        processedContent = await processor.process(input);

        const contentHash = this.database.generateContentHash(processedContent.rawContent);
        this.database.setCachedContent(
          input,
          contentHash,
          JSON.stringify(processedContent),
          this.config.cacheDurationHours,
        );
      }

      const notes = this.notesGenerator.generateNotes(processedContent);

      // Use LLM-driven flashcards when enabled; otherwise synchronous heuristics
      let flashcards: Flashcard[];
      if (this.config.enableLLM && this.llmClient) {
        flashcards = await this.flashcardGenerator.generateFlashcardsAsync(processedContent, notes);
      } else {
        flashcards = this.flashcardGenerator.generateFlashcards(processedContent, notes);
      }

      let notionPageId: string | undefined;
      let notionRecord: NotionRecord | undefined;

      const shouldAttemptNotion = !options?.skipNotion && this.notionIntegrator.isConfigured();

      if (shouldAttemptNotion) {
        try {
          notionPageId = (await this.notionIntegrator.createNotionRecord(notes)) || undefined;
        } catch (error: any) {
          logger.warn({ err: error }, 'Notion integration failed');
        }
      }

      // build a NotionRecord representation regardless of whether it was saved
      notionRecord = {
        title: notes.metadata.title,
        source: notes.metadata.author || notes.metadata.source,
        url: notes.metadata.url,
        filename: notes.metadata.filename,
        date: notes.metadata.publishDate,
        tags: notes.metadata.tags,
        summary: notes.summary,
      };

      // record flashcard count
      flashcardCounter.inc(flashcards.length);

      // end timer with sourceType label
      timerEnd({ sourceType: notes.metadata.sourceType || 'unknown', status: 'success' });

      return {
        success: true,
        notes,
        flashcards,
        notionRecord: shouldAttemptNotion || notionPageId ? notionRecord : undefined,
      };
    } catch (error: any) {
      if (error instanceof ContentProcessingError) {
        try { timerEnd({ sourceType: 'unknown', status: 'error' }); } catch (e) {}
        return {
          success: false,
          error: error.message,
        };
      }

      logger.error({ err: error }, 'Unexpected error in processInput');
      // stop timer on error
      try { timerEnd({ sourceType: 'unknown', status: 'error' }); } catch (e) {}
      return {
        success: false,
        error: `Unexpected error: ${error.message}`,
      };
    }
  }

  /**
   * Finds the appropriate content processor for the given input.
   *
   * @param input - Input string (URL, YouTube link, or PDF path)
   * @returns Matching ContentProcessor or null if no suitable processor found
   */
  private findSuitableProcessor(input: string): ContentProcessor | null {
    return this.processors.find(processor => processor.canProcess(input)) || null;
  }

  /**
   * Updates the application configuration and persists to database.
   * Recreates generators and integrators with new configuration.
   *
   * @param newConfig - Partial configuration with values to update
   */
  updateConfig(newConfig: Partial<AppConfig>): void {
    this.config = { ...this.config, ...newConfig };
    this.database.saveAppConfig(newConfig);

    this.notesGenerator = new NotesGenerator(this.config);

    // Recreate LLM client if enabled
    if (this.config.enableLLM) {
      this.llmClient = this.createLLMClient(this.config);
    } else {
      this.llmClient = undefined;
    }

    this.flashcardGenerator = new FlashcardGenerator(this.config, this.llmClient);
    this.notionIntegrator = new NotionIntegrator(this.config);
  }

  /**
   * Returns a copy of the current application configuration.
   *
   * @returns Current AppConfig object
   */
  getConfig(): AppConfig {
    return { ...this.config };
  }

  /**
   * Tests the Notion API connection with current credentials.
   *
   * @returns True if connection successful, false otherwise
   */
  async testNotionConnection(): Promise<boolean> {
    return await this.notionIntegrator.testConnection();
  }

  /**
   * Clears all cached content from the database.
   *
   * @returns Number of entries cleared
   */
  clearCache(): number {
    return this.database.clearAllCache();
  }

  /**
   * Clears only expired cached content from the database.
   *
   * @returns Number of expired entries cleared
   */
  clearExpiredCache(): number {
    return this.database.clearExpiredCache();
  }

  /**
   * Retrieves statistics about the content cache.
   *
   * @returns Object containing total entries, expired entries, and total size in bytes
   */
  getCacheStats(): { totalEntries: number; expiredEntries: number; totalSize: number } {
    return this.database.getCacheStats();
  }

  /**
   * Exports flashcards to CSV and Anki TSV formats.
   *
   * @param flashcards - Array of flashcards to export
   * @returns Object containing CSV and TSV formatted rows
   */
  exportFlashcards(flashcards: Flashcard[]): { csvRows: string[]; ankiTsvRows: string[] } {
    return this.flashcardGenerator.exportFlashcards(flashcards);
  }

  /**
   * Exports flashcards as .apkg file (Anki package format).
   *
   * @param flashcards - Array of flashcards to export
   * @param outputPath - Path where the .apkg file should be saved
   * @param deckName - Optional name for the Anki deck (defaults to 'Flash-Learn')
   */
  async exportFlashcardsToApkg(
    flashcards: Flashcard[],
    outputPath: string,
    deckName?: string
  ): Promise<void> {
    await this.flashcardGenerator.exportToApkg(flashcards, outputPath, deckName);
  }

  /**
   * Generates a markdown-formatted block suitable for display or export.
   *
   * @param notes - Structured notes to format
   * @returns Markdown-formatted string
   */
  generateNotionBlock(notes: StructuredNotes): string {
    return this.notesGenerator.generateNotionBlock(notes);
  }

  /**
   * Generates a sample preview of flashcards in both CSV and TSV formats.
   *
   * @param flashcards - Array of flashcards to sample
   * @returns Formatted sample string
   */
  generateFlashcardSample(flashcards: Flashcard[]): string {
    return this.flashcardGenerator.generateExportSample(flashcards);
  }

  /**
   * Validates input and determines its type (URL, YouTube, or PDF).
   *
   * @param input - Input string to validate
   * @returns Validation result with type or error message
   */
  validateInput(input: string): { valid: boolean; type?: string; error?: string } {
    if (!input || input.trim().length === 0) {
      return { valid: false, error: 'Input is empty' };
    }

    if (isValidUrl(input)) {
      if (isYouTubeUrl(input)) {
        return { valid: true, type: 'youtube' };
      }
      return { valid: true, type: 'url' };
    }

    if (isPdfFile(input)) {
      const fs = require('fs');
      if (fs.existsSync(input)) {
        return { valid: true, type: 'pdf' };
      }
      return { valid: false, error: 'PDF file not found' };
    }

    return { valid: false, error: 'Unsupported input type. Provide a URL or PDF file path.' };
  }

  /**
   * Performs cleanup operations including closing browser instances and database connections.
   * Should be called before application shutdown.
   */
  async cleanup(): Promise<void> {
    const urlProcessor = this.processors.find(p => p instanceof UrlProcessor) as UrlProcessor;
    if (urlProcessor) {
      await urlProcessor.cleanup();
    }

    this.database.close();
  }

  /**
   * Creates a backup of the SQLite database at the specified path.
   *
   * @param backupPath - Destination path for the database backup
   */
  backup(backupPath: string): void {
    this.database.backup(backupPath);
  }
}
