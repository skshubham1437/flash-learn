import { LearningAgent } from '../../LearningAgent';
import { createLogger } from '../../utils/logger';
import { JobQueue } from '../queue/JobQueue';

const logger = createLogger({ component: 'ProcessController' });

/**
 * Controller for handling content processing requests.
 * Manages job queue submission and status tracking.
 */
export class ProcessController {
  private agent: LearningAgent;
  private queue: JobQueue;

  constructor() {
    this.agent = new LearningAgent();
    this.queue = new JobQueue();
  }

  /**
   * Process content from URL, YouTube, or PDF.
   * Validates input and adds job to processing queue.
   *
   * @param data - Processing request data
   * @returns Job information with jobId and status
   */
  async process(data: any): Promise<any> {
    const { input, skipNotion, config } = data;

    // Apply config overrides
    if (config) {
      this.agent.updateConfig(config);
    }

    // Validate input
    const validation = this.agent.validateInput(input);
    if (!validation.valid) {
      throw new Error(validation.error);
    }

    // Add to queue for async processing
    const job = await this.queue.addJob({
      input,
      skipNotion,
    });

    logger.info({ jobId: job.id, input }, 'Processing job queued');

    return {
      success: true,
      jobId: job.id,
      status: 'queued',
      message: 'Content processing started',
    };
  }

  /**
   * Get status of a processing job.
   *
   * @param jobId - Job identifier
   * @returns Job status or null if not found
   */
  async getStatus(jobId: string): Promise<any> {
    return await this.queue.getJobStatus(jobId);
  }
}
