// Attempt to load prom-client at runtime; if not present (e.g., in test environments), expose no-op fallbacks
let register: any;
let processingHistogram: any;
let llmHistogram: any;
let flashcardCounter: any;
let cacheHitCounter: any;
let cacheMissCounter: any;
let _client: any;

try {
  // Use require so TypeScript won't try to resolve types at compile-time when not installed
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const client = require('prom-client');
  _client = client;
  register = new client.Registry();
  client.collectDefaultMetrics({ register });

  processingHistogram = new client.Histogram({
    name: 'flashlearn_processing_seconds',
    help: 'Processing time per input in seconds',
    labelNames: ['sourceType', 'status'],
    buckets: [0.1, 0.5, 1, 2, 5, 10, 30],
  });

  llmHistogram = new client.Histogram({
    name: 'flashlearn_llm_request_seconds',
    help: 'LLM request duration in seconds',
    buckets: [0.1, 0.5, 1, 2, 5, 10],
  });

  flashcardCounter = new client.Counter({
    name: 'flashlearn_flashcards_generated_total',
    help: 'Total number of flashcards generated',
  });

  cacheHitCounter = new client.Counter({
    name: 'flashlearn_cache_hits_total',
    help: 'Total number of cache hits',
  });

  cacheMissCounter = new client.Counter({
    name: 'flashlearn_cache_misses_total',
    help: 'Total number of cache misses',
  });

  register.registerMetric(processingHistogram);
  register.registerMetric(llmHistogram);
  register.registerMetric(flashcardCounter);
  register.registerMetric(cacheHitCounter);
  register.registerMetric(cacheMissCounter);
} catch (e) {
  // Fallback no-op implementations when prom-client is unavailable
  register = {
    contentType: 'text/plain; version=0.0.4',
    metrics: async () => '',
  };

  const noopTimer = () => () => {};
  processingHistogram = { startTimer: noopTimer };
  llmHistogram = { startTimer: noopTimer };
  flashcardCounter = { inc: (_n: number) => {} };
  cacheHitCounter = { inc: (_n: number) => {} };
  cacheMissCounter = { inc: (_n: number) => {} };
}

/**
 * Push current registry metrics to a Prometheus Pushgateway.
 * This is useful for short-lived CLI processes so metrics appear in Prometheus.
 *
 * @param url Pushgateway base URL (e.g. http://localhost:9091)
 * @param jobName job label to use in Pushgateway
 * @param grouping additional grouping labels
 */
async function pushToGateway(url: string, jobName = 'flashlearn', grouping: Record<string, string> = {}): Promise<void> {
  try {
    if (!_client || !_client.Pushgateway) return;
    const gateway = new _client.Pushgateway(url);
    await new Promise((resolve, reject) => {
      gateway.pushAdd({ jobName, groupings: grouping }, register, (err: any) => {
        if (err) return reject(err);
        resolve(undefined);
      });
    });
  } catch (err) {
    // ignore push errors in CLI runs
  }
}

export { register, processingHistogram, llmHistogram, flashcardCounter, cacheHitCounter, cacheMissCounter, pushToGateway };
