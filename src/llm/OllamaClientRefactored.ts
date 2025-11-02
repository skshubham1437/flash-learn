import axios from 'axios';
import { BaseLLMClient, BaseLLMOptions } from './BaseLLMClient';

/**
 * Ollama client for local LLM models.
 *
 * Supports all Ollama models including:
 * - llama2
 * - mistral
 * - codellama
 * - gemma
 * - phi
 *
 * @example
 * ```typescript
 * const client = new OllamaClientRefactored({
 *   baseUrl: 'http://localhost:11434',
 *   model: 'llama2',
 *   temperature: 0.7
 * });
 *
 * const response = await client.generate('Explain neural networks');
 * ```
 */
export class OllamaClientRefactored extends BaseLLMClient {
  private baseUrl: string;
  private maxRetries: number;
  private retryBackoffMs: number;

  constructor(options: OllamaClientOptions) {
    super(options);
    this.baseUrl = options.baseUrl || 'http://localhost:11434';
    this.maxRetries = options.maxRetries ?? 2;
    this.retryBackoffMs = options.retryBackoffMs ?? 500;
  }

  /**
   * Generate text using Ollama's generate API.
   *
   * @param prompt - Input prompt
   * @returns Generated text response
   */
  async generate(prompt: string): Promise<string> {
    const url = `${this.baseUrl}/api/generate`;

    return this.withRetry(
      async () => {
        try {
          const resp = await axios.post(
            url,
            {
              model: this.model,
              prompt,
              max_tokens: this.maxTokens,
              temperature: this.temperature,
            },
            {
              responseType: 'stream',
              timeout: this.timeoutMs,
              headers: { 'Content-Type': 'application/json' },
            },
          );

          // Handle streaming response
          const stream = (resp as any).data;
          if (stream && typeof stream.on === 'function') {
            return await new Promise<string>((resolve, reject) => {
              let output = '';
              stream.on('data', (chunk: any) => {
                try {
                  const s = chunk.toString();
                  const lines = s.split(/\r?\n/).filter(Boolean);
                  for (const line of lines) {
                    const cleaned = line.replace(/^data: ?/, '');
                    if (cleaned === '[DONE]') continue;
                    output += cleaned;
                  }
                } catch (e) {
                  // Ignore parse errors
                }
              });
              stream.on('end', () => resolve(output.trim()));
              stream.on('error', (err: any) => reject(err));
            });
          }

          // Handle non-stream JSON response
          const data = (resp as any).data;
          if (!data) return '';

          if (typeof data === 'string') return data.trim();
          if (data.text) return String(data.text).trim();

          if (Array.isArray(data.choices) && data.choices.length > 0) {
            const ch = data.choices[0];
            if (ch.message && ch.message.content) return String(ch.message.content).trim();
            if (ch.text) return String(ch.text).trim();
          }

          if (Array.isArray(data.output)) {
            return data.output
              .map((p: any) => (typeof p === 'string' ? p : p.content || ''))
              .join('')
              .trim();
          }

          return JSON.stringify(data);
        } catch (err: any) {
          // Try fallback query-param variant
          try {
            const fallbackUrl = `${this.baseUrl}/api/generate?model=${encodeURIComponent(this.model)}`;
            const r2 = await axios.post(fallbackUrl, { prompt }, { timeout: this.timeoutMs });
            if (r2 && (r2 as any).data) {
              const d = (r2 as any).data;
              if (typeof d === 'string') return d.trim();
              if (d.text) return String(d.text).trim();
              if (Array.isArray(d.output)) return d.output.join('').trim();
              return JSON.stringify(d);
            }
          } catch (fallbackErr) {
            // Throw original error
            throw err;
          }
          throw err;
        }
      },
      this.maxRetries,
      this.retryBackoffMs,
    );
  }

  protected getProviderName(): string {
    return 'ollama';
  }
}

/**
 * Options for Ollama client initialization.
 */
export interface OllamaClientOptions extends BaseLLMOptions {
  /** Ollama base URL */
  baseUrl?: string;
  /** Model to use */
  model: string;
  /** Maximum number of retries */
  maxRetries?: number;
  /** Base backoff time for retries */
  retryBackoffMs?: number;
}
