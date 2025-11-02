import { BaseLLMClient } from './BaseLLMClient';
import { OpenAIClient, OpenAIOptions } from './OpenAIClient';
import { GeminiClient, GeminiOptions } from './GeminiClient';
import { AnthropicClient, AnthropicOptions } from './AnthropicClient';
import { OllamaClientRefactored, OllamaClientOptions } from './OllamaClientRefactored';

/**
 * Factory class for creating LLM client instances based on provider.
 *
 * Supports automatic provider detection and configuration from environment variables.
 *
 * @example
 * ```typescript
 * // Create from config
 * const client = LLMFactory.createFromConfig({
 *   provider: 'openai',
 *   apiKey: 'sk-...',
 *   model: 'gpt-4',
 * });
 *
 * // Create from environment
 * const client = LLMFactory.createFromEnv();
 * ```
 */
export class LLMFactory {
  /**
   * Create an LLM client based on provider configuration.
   *
   * @param config - Provider configuration
   * @returns Configured LLM client instance
   * @throws Error if provider is unsupported or configuration is invalid
   */
  static create(config: LLMProviderConfig): BaseLLMClient {
    switch (config.provider) {
      case 'openai':
        return new OpenAIClient({
          apiKey: config.apiKey!,
          model: config.model || 'gpt-3.5-turbo',
          temperature: config.temperature,
          maxTokens: config.maxTokens,
          timeoutMs: config.timeoutMs,
        } as OpenAIOptions);

      case 'gemini':
        return new GeminiClient({
          apiKey: config.apiKey!,
          model: config.model || 'gemini-pro',
          temperature: config.temperature,
          maxTokens: config.maxTokens,
          timeoutMs: config.timeoutMs,
        } as GeminiOptions);

      case 'anthropic':
        return new AnthropicClient({
          apiKey: config.apiKey!,
          model: config.model || 'claude-3-sonnet-20240229',
          temperature: config.temperature,
          maxTokens: config.maxTokens,
          timeoutMs: config.timeoutMs,
        });

      case 'ollama':
        return new OllamaClientRefactored({
          baseUrl: config.baseUrl || 'http://localhost:11434',
          model: config.model || 'llama2',
          temperature: config.temperature,
          maxTokens: config.maxTokens,
          timeoutMs: config.timeoutMs,
        } as OllamaClientOptions);

      default:
        throw new Error(`Unsupported LLM provider: ${config.provider}`);
    }
  }

  /**
   * Create an LLM client from environment variables.
   *
   * Reads configuration from:
   * - LLM_PROVIDER (openai|gemini|anthropic|ollama)
   * - OPENAI_API_KEY, GEMINI_API_KEY, ANTHROPIC_API_KEY
   * - LLM_MODEL
   * - LLM_TEMPERATURE
   * - LLM_MAX_TOKENS
   * - LLM_TIMEOUT_MS
   *
   * @returns Configured LLM client instance
   * @throws Error if required environment variables are missing
   */
  static createFromEnv(): BaseLLMClient {
    const provider = (process.env.LLM_PROVIDER || 'ollama').toLowerCase() as LLMProvider;

    const config: LLMProviderConfig = {
      provider,
      model: process.env.LLM_MODEL,
      temperature: process.env.LLM_TEMPERATURE
        ? parseFloat(process.env.LLM_TEMPERATURE)
        : undefined,
      maxTokens: process.env.LLM_MAX_TOKENS ? parseInt(process.env.LLM_MAX_TOKENS, 10) : undefined,
      timeoutMs: process.env.LLM_TIMEOUT_MS ? parseInt(process.env.LLM_TIMEOUT_MS, 10) : undefined,
    };

    // Set API key based on provider
    switch (provider) {
      case 'openai':
        config.apiKey = process.env.OPENAI_API_KEY;
        if (!config.apiKey) {
          throw new Error('OPENAI_API_KEY environment variable is required for OpenAI provider');
        }
        config.model = config.model || 'gpt-3.5-turbo';
        break;

      case 'gemini':
        config.apiKey = process.env.GEMINI_API_KEY;
        if (!config.apiKey) {
          throw new Error('GEMINI_API_KEY environment variable is required for Gemini provider');
        }
        config.model = config.model || 'gemini-pro';
        break;

      case 'anthropic':
        config.apiKey = process.env.ANTHROPIC_API_KEY;
        if (!config.apiKey) {
          throw new Error(
            'ANTHROPIC_API_KEY environment variable is required for Anthropic provider',
          );
        }
        config.model = config.model || 'claude-3-sonnet-20240229';
        break;

      case 'ollama':
        config.baseUrl = process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
        config.model = config.model || 'llama2';
        break;

      default:
        throw new Error(`Unsupported LLM provider: ${provider}`);
    }

    return this.create(config);
  }

  /**
   * Get list of supported providers.
   *
   * @returns Array of supported provider names
   */
  static getSupportedProviders(): LLMProvider[] {
    return ['openai', 'gemini', 'anthropic', 'ollama'];
  }

  /**
   * Check if a provider is supported.
   *
   * @param provider - Provider name to check
   * @returns True if provider is supported
   */
  static isProviderSupported(provider: string): boolean {
    return this.getSupportedProviders().includes(provider as LLMProvider);
  }
}

/**
 * Supported LLM providers.
 */
export type LLMProvider = 'openai' | 'gemini' | 'anthropic' | 'ollama';

/**
 * Configuration for LLM provider.
 */
export interface LLMProviderConfig {
  /** Provider name */
  provider: LLMProvider;
  /** API key (required for cloud providers) */
  apiKey?: string;
  /** Base URL (for Ollama) */
  baseUrl?: string;
  /** Model name */
  model?: string;
  /** Sampling temperature */
  temperature?: number;
  /** Maximum tokens */
  maxTokens?: number;
  /** Request timeout */
  timeoutMs?: number;
}
