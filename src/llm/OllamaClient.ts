import axios from 'axios';

export interface OllamaOptions {
  baseUrl?: string; // default http://localhost:11434
  model?: string; // default tinyllama
  maxTokens?: number;
  temperature?: number;
  timeoutMs?: number;
  maxRetries?: number; // new: number of retries on failure
  retryBackoffMs?: number; // base backoff ms
}

export class OllamaClient {
  private baseUrl: string;
  private model: string;
  private maxTokens: number;
  private temperature: number;
  private timeoutMs: number;
  private maxRetries: number;
  private retryBackoffMs: number;

  constructor(options?: OllamaOptions) {
    this.baseUrl = options?.baseUrl || 'http://localhost:11434';
    this.model = options?.model || 'tinyllama';
    this.maxTokens = options?.maxTokens ?? 512;
    this.temperature = options?.temperature ?? 0.2;
    this.timeoutMs = options?.timeoutMs ?? 60000;
    this.maxRetries = options?.maxRetries ?? 2; // default: 2 retries (3 attempts)
    this.retryBackoffMs = options?.retryBackoffMs ?? 500; // base backoff
  }

  private sleep(ms: number) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  async generate(prompt: string): Promise<string> {
    const url = `${this.baseUrl}/api/generate`;

    let attempt = 0;
    let lastError: any = null;

    while (attempt <= this.maxRetries) {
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

        // If response is a stream (SSE-style), read it and collect text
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
                // ignore parse errors
              }
            });
            stream.on('end', () => resolve(output.trim()));
            stream.on('error', (err: any) => reject(err));
          });
        }

        // Otherwise try to parse non-stream JSON body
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
        lastError = err;
        attempt += 1;
        if (attempt > this.maxRetries) break;
        // Exponential backoff jitter
        const backoff = this.retryBackoffMs * Math.pow(2, attempt - 1);
        const jitter = Math.floor(Math.random() * Math.min(1000, backoff));
        await this.sleep(backoff + jitter);

        // try fallback query-param variant before next attempt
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
        } catch (e) {
          lastError = e;
          // continue to retry loop
        }
      }
    }

    throw new Error(
      `Ollama generate failed after ${attempt} attempts: ${(lastError as any)?.message || String(lastError)}`,
    );
  }
}
