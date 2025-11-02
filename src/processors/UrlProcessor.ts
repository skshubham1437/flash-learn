import puppeteer, { Browser, Page } from 'puppeteer';
import * as cheerio from 'cheerio';
import axios from 'axios';
import { ContentProcessor, ProcessedContent, ContentMetadata, ContentSection } from '../types';
import { ContentProcessingError, PaywallError, NetworkError } from '../utils/errors';
import { sanitizeText, estimateReadingTime, extractTags, isValidUrl } from '../utils/helpers';
import logger from '../utils/logger';
import { browserPool } from '../utils/BrowserPool';

export class UrlProcessor extends ContentProcessor {
  private browser?: Browser;

  canProcess(input: string): boolean {
    return isValidUrl(input) && !input.includes('youtube.com') && !input.includes('youtu.be');
  }

  async process(input: string): Promise<ProcessedContent> {
    if (!this.canProcess(input)) {
      throw new ContentProcessingError('Invalid URL provided', input);
    }

    try {
      let content = await this.fetchContentWithPuppeteer(input);
      if (!content) {
        content = await this.fetchContentWithAxios(input);
      }

      if (!content) {
        throw new PaywallError(input);
      }

      return this.parseContent(content, input);
    } catch (error: any) {
      if (error instanceof ContentProcessingError) {
        throw error;
      }
      throw new NetworkError(input, `Failed to process URL: ${error.message}`);
    }
  }

  private async fetchContentWithPuppeteer(url: string): Promise<string | null> {
    try {
      // Acquire a browser from the pool (best-effort reuse)
      const browser = await browserPool.acquire();
      const page = await browser.newPage();
      await page.setUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36');

      const response = await page.goto(url, { waitUntil: 'networkidle0', timeout: 30000 });

      if (!response || response.status() >= 400) {
        await page.close();
        // release browser back to pool
        browserPool.release(browser);
        return null;
      }

      const content = await page.content();
      await page.close();

      // release browser back to pool
      browserPool.release(browser);

      if (this.isPaywalled(content)) {
        return null;
      }

      return content;
    } catch (error: any) {
      logger.warn({ err: error, url }, 'Puppeteer failed, falling back to axios');
      return null;
    }
  }

  private async fetchContentWithAxios(url: string): Promise<string | null> {
    try {
      const response = await axios.get(url, {
        timeout: 15000,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        },
      });

      if (this.isPaywalled(response.data)) {
        return null;
      }

      return response.data;
    } catch (error: any) {
      logger.warn({ err: error, url }, 'Axios failed to fetch content');
      return null;
    }
  }

  private isPaywalled(content: string): boolean {
    // Exclude known public domains from paywall detection
    const publicDomains = [
      'wikipedia.org',
      'wikimedia.org',
      'example.com',
      'github.com',
      'docs.microsoft.com',
    ];
    if (publicDomains.some(domain => content.includes(domain))) {
      return false;
    }

    const paywallIndicators = [
      'paywall',
      'subscribe',
      'premium',
      'login required',
      'create account',
      'sign in to continue',
      'membership required',
    ];

    const lowerContent = content.toLowerCase();
    // Only trigger paywall if at least two indicators are present
    const matches = paywallIndicators.filter(indicator => lowerContent.includes(indicator));
    return matches.length >= 2;
  }

  private parseContent(html: string, url: string): ProcessedContent {
    const $: cheerio.Root = cheerio.load(html);

    $('script, style, nav, footer, aside, .advertisement, .ads, .social, .comments').remove();

    const title = this.extractTitle($);
    const author = this.extractAuthor($);
    const publishDate = this.extractPublishDate($);
    const mainContent = this.extractMainContent($);
    const sections = this.extractSections($, mainContent);

    const cleanContent = sanitizeText(mainContent);
    const estimatedTime = estimateReadingTime(cleanContent);
    const tags = extractTags(cleanContent, title);

    const keyPoints = this.extractKeyPoints(sections);
    const supportingEvidence = this.extractSupportingEvidence($);
    const usefulQuotes = this.extractQuotes($);
    const mainThesis = this.extractMainThesis(cleanContent);

    const metadata: ContentMetadata = {
      title,
      author,
      source: new URL(url).hostname,
      url,
      publishDate,
      estimatedReadingTime: estimatedTime,
      tags,
      sourceType: 'url',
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

  private extractTitle($: cheerio.Root): string {
    let title = $('h1').first().text().trim();
    if (!title) {
      title = $('title').text().trim();
    }
    if (!title) {
      title = $('meta[property="og:title"]').attr('content') || '';
    }
    return sanitizeText(title) || 'Untitled';
  }

  private extractAuthor($: cheerio.Root): string | undefined {
    const authorSelectors = [
      'meta[name="author"]',
      'meta[property="article:author"]',
      '.author',
      '.byline',
      '[rel="author"]',
    ];

    for (const selector of authorSelectors) {
      const author = $(selector).attr('content') || $(selector).text().trim();
      if (author) {
        return sanitizeText(author);
      }
    }
    return undefined;
  }

  private extractPublishDate($: cheerio.Root): Date | undefined {
    const dateSelectors = [
      'meta[property="article:published_time"]',
      'meta[name="date"]',
      'time[datetime]',
      '.date',
      '.published',
    ];

    for (const selector of dateSelectors) {
      const dateStr =
        $(selector).attr('content') || $(selector).attr('datetime') || $(selector).text().trim();
      if (dateStr) {
        const date = new Date(dateStr);
        if (!isNaN(date.getTime())) {
          return date;
        }
      }
    }
    return undefined;
  }

  private extractMainContent($: cheerio.Root): string {
    const contentSelectors = [
      'article',
      '.post-content',
      '.entry-content',
      '.content',
      'main',
      '.main-content',
    ];

    for (const selector of contentSelectors) {
      const content = $(selector).text().trim();
      if (content && content.length > 200) {
        return content;
      }
    }

    const bodyText = $('body').text().trim();
    return bodyText || 'No content found';
  }

  private extractSections($: cheerio.Root, mainContent: string): ContentSection[] {
    const sections: ContentSection[] = [];
    const headings = $('h1, h2, h3, h4, h5, h6');

    if (headings.length === 0) {
      return [
        {
          heading: 'Main Content',
          level: 1,
          content: [mainContent],
        },
      ];
    }

    headings.each((_: number, element: cheerio.Element) => {
      const heading = $(element);
      const headingText = heading.text().trim();
      const level = parseInt((element as any).tagName?.charAt(1) || '1');

      let content = '';
      let nextElement = heading.next();

      while (nextElement.length && !nextElement.is('h1, h2, h3, h4, h5, h6')) {
        content += nextElement.text() + ' ';
        nextElement = nextElement.next();
      }

      if (headingText && content.trim()) {
        sections.push({
          heading: headingText,
          level,
          content: [sanitizeText(content)],
        });
      }
    });

    return sections;
  }

  private extractKeyPoints(sections: ContentSection[]): string[] {
    const keyPoints: string[] = [];

    sections.forEach(section => {
      const content = section.content.join(' ');
      const sentences = content.split(/[.!?]+/).filter(s => s.trim().length > 20);

      sentences.slice(0, 2).forEach(sentence => {
        const trimmed = sentence.trim();
        if (trimmed && trimmed.length > 20) {
          keyPoints.push(trimmed);
        }
      });
    });

    return keyPoints.slice(0, 10);
  }

  private extractSupportingEvidence($: cheerio.Root): string[] {
    const evidence: string[] = [];

    $('blockquote, .quote, .citation').each((_: number, element: cheerio.Element) => {
      const text = $(element).text().trim();
      if (text && text.length > 30) {
        evidence.push(sanitizeText(text));
      }
    });

    return evidence.slice(0, 5);
  }

  private extractQuotes($: cheerio.Root): string[] {
    const quotes: string[] = [];

    $('blockquote, q, .quote').each((_: number, element: cheerio.Element) => {
      const quote = $(element).text().trim();
      if (quote && quote.length > 20 && quote.length < 300) {
        quotes.push(`"${sanitizeText(quote)}"`);
      }
    });

    return quotes.slice(0, 3);
  }

  private extractMainThesis(content: string): string {
    const paragraphs = content.split('\n\n').filter(p => p.trim().length > 50);

    if (paragraphs.length > 0) {
      const firstParagraph = paragraphs[0].trim();
      return firstParagraph.length > 300 ? truncateText(firstParagraph, 300) : firstParagraph;
    }

    return 'Main thesis could not be extracted from content.';
  }

  async cleanup(): Promise<void> {
    // Drain the browser pool (close idle browsers)
    try {
      // Note: browserPool.drain will close pooled browsers
      await browserPool.drain();
    } catch (e) {
      logger.warn({ err: e }, 'Failed to drain browser pool during cleanup');
    }
  }
}

function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return text.substring(0, maxLength - 3) + '...';
}
