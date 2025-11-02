import { YoutubeTranscript } from 'youtube-transcript';
import { ContentProcessor, ProcessedContent, ContentMetadata, ContentSection } from '../types';
import { ContentProcessingError, NetworkError } from '../utils/errors';
import { sanitizeText, extractTags, isYouTubeUrl, extractYouTubeVideoId } from '../utils/helpers';
import logger from '../utils/logger';

interface TranscriptItem {
  text: string;
  duration: number;
  offset: number;
}

export class YouTubeProcessor extends ContentProcessor {
  canProcess(input: string): boolean {
    return isYouTubeUrl(input);
  }

  async process(input: string): Promise<ProcessedContent> {
    if (!this.canProcess(input)) {
      throw new ContentProcessingError('Invalid YouTube URL provided', input);
    }

    const videoId = extractYouTubeVideoId(input);
    if (!videoId) {
      throw new ContentProcessingError('Could not extract video ID from URL', input);
    }

    const startTime = Date.now();
    try {
      const transcript = await YoutubeTranscript.fetchTranscript(videoId);
      const videoInfo = await this.getVideoInfo(input);

      const result = this.parseTranscript(transcript, videoInfo, input);
      const durationMs = Date.now() - startTime;
      logger.info({ videoId, durationMs, transcriptLength: transcript?.length ?? 0 }, 'YouTube processing completed');
      return result;
    } catch (error: any) {
      logger.error({ err: error, videoId }, 'YouTube processing failed');
      throw new NetworkError(input, `Failed to fetch YouTube transcript: ${error.message}`);
    }
  }

  private async getVideoInfo(
    url: string,
  ): Promise<{ title: string; channelName?: string; duration?: number }> {
    const videoId = extractYouTubeVideoId(url);
    const timeoutMs = parseInt(process.env.YT_METADATA_TIMEOUT_MS || '5000', 10);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const metaStart = Date.now();
      const response = await fetch(
        `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`,
        { signal: controller.signal },
      );

      if (response.ok) {
        const data: any = await response.json();
        const metaFetchMs = Date.now() - metaStart;
        logger.debug({ videoId, metaFetchMs }, 'Fetched video metadata');
        return {
          title: data.title,
          channelName: data.author_name,
        };
      }
    } catch (error: any) {
      // fetch may throw on abort or network errors
      logger.warn({ err: error, videoId }, 'Could not fetch video metadata');
    } finally {
      clearTimeout(timeout);
    }

    return { title: 'YouTube Video' };
  }

  private parseTranscript(
    transcript: TranscriptItem[],
    videoInfo: { title: string; channelName?: string; duration?: number },
    url: string,
  ): ProcessedContent {
    const fullText = transcript && transcript.length > 0 ? transcript.map(item => item.text).join(' ') : '';
    const cleanContent = sanitizeText(fullText || '');

    const totalDuration = transcript && transcript.length > 0 ? Math.max(...transcript.map(item => item.offset + item.duration)) : 0;
    const estimatedDurationMinutes = Math.ceil((totalDuration || 0) / 60000);

    const tags = extractTags(cleanContent, videoInfo.title);
    const sections = transcript && transcript.length > 0 ? this.extractSectionsFromTranscript(transcript) : [{ heading: 'Transcript', level: 1, content: [cleanContent || ''] }];
    const keyPoints = this.extractKeyPointsFromTranscript(transcript);
    const supportingEvidence = this.extractEvidenceFromTranscript(transcript);
    const usefulQuotes = this.extractQuotesFromTranscript(transcript);
    const mainThesis = this.extractMainThesis(cleanContent);

    const metadata: ContentMetadata = {
      title: videoInfo.title,
      author: videoInfo.channelName,
      source: 'YouTube',
      url,
      estimatedDuration: estimatedDurationMinutes,
      tags,
      sourceType: 'youtube',
    };

    return {
      metadata,
      mainThesis,
      sections,
      keyPoints,
      supportingEvidence,
      usefulQuotes,
      rawContent: cleanContent,
    };
  }

  private extractSectionsFromTranscript(transcript: TranscriptItem[]): ContentSection[] {
    const sections: ContentSection[] = [];
    const chunkSize = Math.ceil(transcript.length / 5);

    for (let i = 0; i < transcript.length; i += chunkSize) {
      const chunk = transcript.slice(i, i + chunkSize);
      const chunkText = chunk.map(item => item.text).join(' ');
      const startTime = Math.floor(chunk[0].offset / 60000);

      sections.push({
        heading: `Segment ${Math.floor(i / chunkSize) + 1} (${startTime}:00)`,
        level: 2,
        content: [sanitizeText(chunkText)],
      });
    }

    return sections;
  }

  private extractKeyPointsFromTranscript(transcript: TranscriptItem[]): string[] {
    const keyPoints: string[] = [];
    const sentences = this.extractSentencesFromTranscript(transcript);

    const importantPhrases = [
      'important',
      'key',
      'crucial',
      'essential',
      'remember',
      'main point',
      'takeaway',
      'conclusion',
      'summary',
    ];

    sentences.forEach(sentence => {
      const lowerSentence = sentence.toLowerCase();
      if (importantPhrases.some(phrase => lowerSentence.includes(phrase))) {
        if (sentence.length > 20 && sentence.length < 200) {
          keyPoints.push(sanitizeText(sentence));
        }
      }
    });

    if (keyPoints.length < 3) {
      sentences.slice(0, 5).forEach(sentence => {
        if (sentence.length > 30 && sentence.length < 150) {
          keyPoints.push(sanitizeText(sentence));
        }
      });
    }

    return keyPoints.slice(0, 8);
  }

  private extractEvidenceFromTranscript(transcript: TranscriptItem[]): string[] {
    const evidence: string[] = [];
    const sentences = this.extractSentencesFromTranscript(transcript);

    const evidenceIndicators = [
      'study shows',
      'research indicates',
      'according to',
      'data suggests',
      'statistics show',
      'evidence shows',
      'for example',
      'specifically',
      'in fact',
    ];

    sentences.forEach(sentence => {
      const lowerSentence = sentence.toLowerCase();
      if (evidenceIndicators.some(indicator => lowerSentence.includes(indicator))) {
        if (sentence.length > 30 && sentence.length < 300) {
          evidence.push(sanitizeText(sentence));
        }
      }
    });

    return evidence.slice(0, 5);
  }

  private extractQuotesFromTranscript(transcript: TranscriptItem[]): string[] {
    const quotes: string[] = [];
    const sentences = this.extractSentencesFromTranscript(transcript);

    const quoteIndicators = [
      'said',
      'quote',
      'mentioned',
      'stated',
      'explained',
      'according to',
      'as they say',
      'famous quote',
    ];

    sentences.forEach(sentence => {
      const lowerSentence = sentence.toLowerCase();
      if (quoteIndicators.some(indicator => lowerSentence.includes(indicator))) {
        if (sentence.length > 20 && sentence.length < 250) {
          quotes.push(`"${sanitizeText(sentence)}"`);
        }
      }
    });

    return quotes.slice(0, 3);
  }

  private extractSentencesFromTranscript(transcript: TranscriptItem[]): string[] {
    const fullText = transcript.map(item => item.text).join(' ');
    return fullText
      .split(/[.!?]+/)
      .map(s => s.trim())
      .filter(s => s.length > 10);
  }

  private extractMainThesis(content: string): string {
    const sentences = content.split(/[.!?]+/).filter(s => s.trim().length > 30);

    if (sentences.length > 0) {
      const firstMeaningfulSentence = sentences.find(s => s.trim().length > 50);
      if (firstMeaningfulSentence) {
        const thesis = firstMeaningfulSentence.trim();
        return thesis.length > 300 ? thesis.substring(0, 300) + '...' : thesis;
      }
    }

    return 'Main thesis could not be extracted from transcript.';
  }
}
