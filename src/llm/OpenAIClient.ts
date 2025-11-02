import OpenAI from 'openai';
import { BaseLLMClient, BaseLLMOptions } from './BaseLLMClient';

/**
 * OpenAI client for GPT-3.5 and GPT-4 models.
 *
 * Supports all OpenAI chat models including:
 * - gpt-4-turbo
 * - gpt-4
 * - gpt-3.5-turbo
 *
 * @example
 * ```typescript
 * const client = new OpenAIClient({
 *   apiKey: 'sk-...',
 *   model: 'gpt-4-turbo',
 *   temperature: 0.7
 * });
 *
 * const response = await client.generate('Explain TypeScript');
 * ```
 */
export class OpenAIClient extends BaseLLMClient {
  private client: OpenAI;
  private apiKey: string;

  constructor(options: OpenAIOptions) {
    super(options);
    this.apiKey = options.apiKey;
    this.client = new OpenAI({
      apiKey: this.apiKey,
      timeout: this.timeoutMs,
    });
  }

  /**
   * Generate text using OpenAI's chat completion API.
   *
   * @param prompt - Input prompt
   * @returns Generated text response
   */
  async generate(prompt: string): Promise<string> {
    return this.withRetry(async () => {
      const completion = await this.client.chat.completions.create({
        model: this.model,
        messages: [
          {
            role: 'user',
            content: prompt,
          },
        ],
        temperature: this.temperature,
        max_tokens: this.maxTokens,
      });

      const content = completion.choices[0]?.message?.content;
      if (!content) {
        throw new Error('OpenAI returned empty response');
      }

      return content.trim();
    });
  }

  /**
   * Generate text with streaming support.
   *
   * @param prompt - Input prompt
   * @param onChunk - Callback for each chunk
   * @returns Complete generated text
   */
  async generateStream(prompt: string, onChunk?: (chunk: string) => void): Promise<string> {
    const stream = await this.client.chat.completions.create({
      model: this.model,
      messages: [
        {
          role: 'user',
          content: prompt,
        },
      ],
      temperature: this.temperature,
      max_tokens: this.maxTokens,
      stream: true,
    });

    let fullResponse = '';

    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content || '';
      fullResponse += content;
      if (onChunk && content) {
        onChunk(content);
      }
    }

    return fullResponse.trim();
  }

  protected getProviderName(): string {
    return 'openai';
  }
}

/**
 * Options for OpenAI client initialization.
 */
export interface OpenAIOptions extends BaseLLMOptions {
  /** OpenAI API key */
  apiKey: string;
  /** Model to use (gpt-4-turbo, gpt-4, gpt-3.5-turbo) */
  model: string;
  /** Optional organization ID */
  organization?: string;
}
