import Bull, { Job, Queue } from 'bull';
import { LearningAgent } from '../../LearningAgent';
import { createLogger } from '../../utils/logger';

const logger = createLogger({ component: 'JobQueue' });

/**
 * Job queue manager for async content processing.
 * Uses Bull with Redis for reliable job processing.
 */
export class JobQueue {
  private queue: Queue;
  private agent: LearningAgent;

  constructor() {
    this.agent = new LearningAgent();

    // Initialize Bull queue with Redis
    this.queue = new Bull('flash-learn-processing', {
      redis: {
        host: process.env.REDIS_HOST || 'localhost',
        port: parseInt(process.env.REDIS_PORT || '6379', 10),
      },
    });

    // Process jobs
    this.queue.process(async (job: Job) => {
      return await this.processJob(job);
    });

    // Event handlers
    this.queue.on('completed', job => {
      logger.info({ jobId: job.id }, 'Job completed');
    });

    this.queue.on('failed', (job, err) => {
      logger.error({ jobId: job?.id, err }, 'Job failed');
    });
  }

  /**
   * Add a new job to the processing queue.
   *
   * @param data - Job data containing input and options
   * @returns Job instance
   */
  async addJob(data: any): Promise<Job> {
    return await this.queue.add(data, {
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 2000,
      },
    });
  }

  /**
   * Get status of a job by ID.
   *
   * @param jobId - Job identifier
   * @returns Job status or null if not found
   */
  async getJobStatus(jobId: string): Promise<any> {
    const job = await this.queue.getJob(jobId);
    if (!job) return null;

    const state = await job.getState();
    const progress = job.progress();

    return {
      jobId: job.id,
      status: state,
      progress,
      data: state === 'completed' ? job.returnvalue : null,
      error: state === 'failed' ? job.failedReason : null,
    };
  }

  /**
   * Process a job from the queue.
   *
   * @param job - Job to process
   * @returns Processing result
   */
  private async processJob(job: Job): Promise<any> {
    const { input, skipNotion } = job.data;

    logger.info({ jobId: job.id, input }, 'Processing job');

    job.progress(10);

    const result = await this.agent.processInput(input, { skipNotion });

    job.progress(100);

    if (!result.success) {
      throw new Error(result.error);
    }

    return result;
  }
}
