import * as fs from 'fs';
import * as readline from 'readline';
import * as path from 'path';
import pLimit from 'p-limit';
import { LearningAgent } from '../LearningAgent';
import { ProcessingResult } from '../types';
import logger from '../utils/logger';
import { processingHistogram, flashcardCounter, pushToGateway } from '../api/metrics';

export interface BatchOptions {
  concurrency?: number;
  output?: string;
  skipNotion?: boolean;
}

export async function runBatch(
  filePath: string,
  options: BatchOptions = {},
  agent?: LearningAgent,
): Promise<{ successes: number; failures: number }> {
  const ag = agent || new LearningAgent();
  const concurrency = options.concurrency || 3;
  const outDir = path.resolve(options.output || './output');

  if (!fs.existsSync(filePath)) throw new Error(`Batch file not found: ${filePath}`);
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

  const rl = readline.createInterface({
    input: fs.createReadStream(filePath),
    crlfDelay: Infinity,
  });

  const lines: string[] = [];
  for await (const line of rl) {
    const trimmed = line.trim();
    if (trimmed) lines.push(trimmed);
  }

  const limit = pLimit(concurrency);

  let successes = 0;
  let failures = 0;
  let totalFlashcards = 0;

  const tasks = lines.map(input =>
    limit(async () => {
      const timerEnd = processingHistogram.startTimer();
      const startTime = Date.now();

      try {
        const validation = ag.validateInput(input);
        const sourceType = validation.type || 'unknown';

        const res: ProcessingResult = await ag.processInput(input, { skipNotion: options.skipNotion });

        if (res.success) {
          const processingTime = ((Date.now() - startTime) / 1000).toFixed(2);

          // Save outputs
          if (res.notes) {
            const notesFile = path.join(outDir, `notes-${Date.now()}-${Math.random().toString(36).slice(2,8)}.md`);
            fs.writeFileSync(notesFile, ag.generateNotionBlock(res.notes));
          }

          if (res.flashcards) {
            const timestamp = Date.now();
            const randomId = Math.random().toString(36).slice(2,8);

            // Generate .apkg file
            const apkgFile = path.join(outDir, `flashcards-${timestamp}-${randomId}.apkg`);
            const deckName = res.notes?.metadata.title || 'Flash-Learn';
            await ag.exportFlashcardsToApkg(res.flashcards, apkgFile, deckName);

            // Update metrics
            flashcardCounter.inc(res.flashcards.length);
            totalFlashcards += res.flashcards.length;
          }

          successes++;
          timerEnd({ sourceType, status: 'success' });

          logger.info({
            input,
            sourceType,
            flashcardCount: res.flashcards?.length || 0,
            processingTime
          }, 'Batch item processed successfully');
        } else {
          failures++;
          timerEnd({ sourceType, status: 'error' });
          logger.warn({ input, error: res.error }, 'Batch item failed');
        }
      } catch (err: any) {
        failures++;
        timerEnd({ sourceType: 'unknown', status: 'error' });
        logger.error({ input, err }, 'Batch item error');
      }
    }),
  );

  await Promise.all(tasks);

  logger.info({
    totalItems: lines.length,
    successes,
    failures,
    totalFlashcards,
    concurrency
  }, 'Batch processing completed');

  // If running as a short-lived CLI, push metrics to Pushgateway so Prometheus can scrape them
  try {
    const pushUrl = process.env.PUSHGATEWAY_URL || 'http://localhost:9091';
    await pushToGateway(pushUrl, 'flashlearn_cli', { instance: process.env.HOSTNAME || 'local' });
  } catch (err) {
    // ignore push errors
  }

  return { successes, failures };
}
