/**
 * Base abstract class for all LLM providers.
 * Provides a common interface for different LLM services.
 *
 * Supported providers:
 * - OpenAI (GPT-3.5, GPT-4)
 * - Google Gemini
 * - Anthropic Claude
 * - Ollama (local models)
 *
 * @example
 * ```typescript
 * class MyLLMClient extends BaseLLMClient {
 *   async generate(prompt: string): Promise<string> {
 *     // Implementation
 *   }
 * }
 * ```
 */
export abstract class BaseLLMClient {
  protected model: string;
  protected temperature: number;
  protected maxTokens: number;
  protected timeoutMs: number;

  constructor(options: BaseLLMOptions) {
    this.model = options.model;
    this.temperature = options.temperature ?? 0.2;
    this.maxTokens = options.maxTokens ?? 512;
    this.timeoutMs = options.timeoutMs ?? 60000;
  }

  /**
   * Generate text completion from a prompt.
   *
   * @param prompt - The input prompt for the LLM
   * @returns Generated text response
   * @throws Error if generation fails
   */
  abstract generate(prompt: string): Promise<string>;

  /**
   * Test connection to the LLM provider.
   *
   * @returns True if connection successful, false otherwise
   */
  async testConnection(): Promise<boolean> {
    try {
      const response = await this.generate('Hello, respond with OK');
      return response.length > 0;
    } catch {
      return false;
    }
  }

  /**
   * Get information about the current model.
   *
   * @returns Model information object
   */
  getModelInfo(): ModelInfo {
    return {
      provider: this.getProviderName(),
      model: this.model,
      temperature: this.temperature,
      maxTokens: this.maxTokens,
    };
  }

  /**
   * Get the provider name.
   * Must be implemented by subclasses.
   */
  protected abstract getProviderName(): string;

  /**
   * Helper method to implement retry logic with exponential backoff.
   *
   * @param fn - Function to retry
   * @param maxRetries - Maximum number of retry attempts
   * @param baseBackoffMs - Base backoff time in milliseconds
   * @returns Result from the function
   */
  protected async withRetry<T>(
    fn: () => Promise<T>,
    maxRetries: number = 2,
    baseBackoffMs: number = 500,
  ): Promise<T> {
    let lastError: any;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await fn();
      } catch (error) {
        lastError = error;

        if (attempt < maxRetries) {
          const backoff = baseBackoffMs * Math.pow(2, attempt);
          const jitter = Math.floor(Math.random() * Math.min(1000, backoff));
          await this.sleep(backoff + jitter);
        }
      }
    }

    throw lastError;
  }

  /**
   * Helper method to sleep for a specified duration.
   *
   * @param ms - Milliseconds to sleep
   */
  protected sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

/**
 * Base options for all LLM clients.
 */
export interface BaseLLMOptions {
  /** Model name/identifier */
  model: string;
  /** Sampling temperature (0-2) */
  temperature?: number;
  /** Maximum tokens to generate */
  maxTokens?: number;
  /** Request timeout in milliseconds */
  timeoutMs?: number;
}

/**
 * Model information returned by getModelInfo()
 */
export interface ModelInfo {
  /** Provider name (openai, gemini, anthropic, ollama) */
  provider: string;
  /** Model identifier */
  model: string;
  /** Current temperature setting */
  temperature: number;
  /** Current max tokens setting */
  maxTokens: number;
}
