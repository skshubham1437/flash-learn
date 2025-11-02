import { GoogleGenerativeAI, GenerativeModel } from '@google/generative-ai';
import { BaseLLMClient, BaseLLMOptions } from './BaseLLMClient';

/**
 * Google Gemini client for Gemini Pro and other Gemini models.
 *
 * Supports:
 * - gemini-pro
 * - gemini-pro-vision
 *
 * @example
 * ```typescript
 * const client = new GeminiClient({
 *   apiKey: 'AIza...',
 *   model: 'gemini-pro',
 *   temperature: 0.7
 * });
 *
 * const response = await client.generate('Explain machine learning');
 * ```
 */
export class GeminiClient extends BaseLLMClient {
  private client: GoogleGenerativeAI;
  private generativeModel: GenerativeModel;
  private apiKey: string;

  constructor(options: GeminiOptions) {
    super(options);
    this.apiKey = options.apiKey;
    this.client = new GoogleGenerativeAI(this.apiKey);
    this.generativeModel = this.client.getGenerativeModel({
      model: options.model,
    });
  }

  /**
   * Generate text using Google Gemini API.
   *
   * @param prompt - Input prompt
   * @returns Generated text response
   */
  async generate(prompt: string): Promise<string> {
    return this.withRetry(async () => {
      const result = await this.generativeModel.generateContent({
        contents: [
          {
            role: 'user',
            parts: [{ text: prompt }],
          },
        ],
        generationConfig: {
          temperature: this.temperature,
          maxOutputTokens: this.maxTokens,
        },
      });

      const response = await result.response;
      const text = response.text();

      if (!text) {
        throw new Error('Gemini returned empty response');
      }

      return text.trim();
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
    const result = await this.generativeModel.generateContentStream({
      contents: [
        {
          role: 'user',
          parts: [{ text: prompt }],
        },
      ],
      generationConfig: {
        temperature: this.temperature,
        maxOutputTokens: this.maxTokens,
      },
    });

    let fullResponse = '';

    for await (const chunk of result.stream) {
      const chunkText = chunk.text();
      fullResponse += chunkText;
      if (onChunk && chunkText) {
        onChunk(chunkText);
      }
    }

    return fullResponse.trim();
  }

  protected getProviderName(): string {
    return 'gemini';
  }
}

/**
 * Options for Gemini client initialization.
 */
export interface GeminiOptions extends BaseLLMOptions {
  /** Google AI API key */
  apiKey: string;
  /** Model to use (gemini-pro, gemini-pro-vision) */
  model: string;
}
