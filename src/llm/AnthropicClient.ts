import Anthropic from '@anthropic-ai/sdk';
import { BaseLLMClient, BaseLLMOptions } from './BaseLLMClient';

/**
 * Anthropic Claude client for Claude 3 models.
 *
 * Supports:
 * - claude-3-opus-20240229
 * - claude-3-sonnet-20240229
 * - claude-3-haiku-20240307
 *
 * @example
 * ```typescript
 * const client = new AnthropicClient({
 *   apiKey: 'sk-ant-...',
 *   model: 'claude-3-sonnet-20240229',
 *   temperature: 0.7
 * });
 *
 * const response = await client.generate('Explain quantum computing');
 * ```
 */
export class AnthropicClient extends BaseLLMClient {
  private client: Anthropic;
  private apiKey: string;

  constructor(options: AnthropicOptions) {
    super(options);
    this.apiKey = options.apiKey;
    this.client = new Anthropic({
      apiKey: this.apiKey,
      timeout: this.timeoutMs,
    });
  }

  /**
   * Generate text using Anthropic's messages API.
   *
   * @param prompt - Input prompt
   * @returns Generated text response
   */
  async generate(prompt: string): Promise<string> {
    return this.withRetry(async () => {
      const message = await (this.client as any).messages.create({
        model: this.model,
        max_tokens: this.maxTokens,
        temperature: this.temperature,
        messages: [
          {
            role: 'user',
            content: prompt,
          },
        ],
      });

      const content = message.content[0];
      if (content.type !== 'text') {
        throw new Error('Anthropic returned non-text response');
      }

      return content.text.trim();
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
    const stream = await (this.client as any).messages.create({
      model: this.model,
      max_tokens: this.maxTokens,
      temperature: this.temperature,
      messages: [
        {
          role: 'user',
          content: prompt,
        },
      ],
      stream: true,
    });

    let fullResponse = '';

    for await (const event of stream) {
      if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
        const text = event.delta.text;
        fullResponse += text;
        if (onChunk) {
          onChunk(text);
        }
      }
    }

    return fullResponse.trim();
  }

  protected getProviderName(): string {
    return 'anthropic';
  }
}

/**
 * Options for Anthropic client initialization.
 */
export interface AnthropicOptions extends BaseLLMOptions {
  /** Anthropic API key */
  apiKey: string;
  /** Model to use (claude-3-opus, claude-3-sonnet, claude-3-haiku) */
  model: string;
}
