import * as fs from 'fs';
import * as path from 'path';
import { ContentProcessor, ProcessedContent, ContentMetadata, ContentSection } from '../types';
import { ContentProcessingError } from '../utils/errors';
import { sanitizeText, estimateReadingTime, extractTags, isPdfFile } from '../utils/helpers';

export class PdfProcessor extends ContentProcessor {
  canProcess(input: string): boolean {
    return isPdfFile(input) && fs.existsSync(input);
  }

  // Load pdf-parse lazily inside process() to avoid requiring ESM modules at import time
  // which can break test runners that load modules before transforms run.
  // We still keep the type as any for runtime use.
  private pdfParse: any;

  async process(input: string): Promise<ProcessedContent> {
    if (!this.canProcess(input)) {
      throw new ContentProcessingError('Invalid PDF file path or file does not exist', input);
    }

    try {
      const buffer = fs.readFileSync(input);
      if (!this.pdfParse) {
        // require at runtime
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        this.pdfParse = require('pdf-parse');
      }
      const pdfData = await this.pdfParse(buffer);

      return this.parseContent(pdfData, input);
    } catch (error: any) {
      throw new ContentProcessingError(`Failed to process PDF: ${error.message}`, input);
    }
  }

  private parseContent(pdfData: any, filePath: string): ProcessedContent {
    const rawText = pdfData.text;
    const cleanContent = sanitizeText(rawText);

    const filename = path.basename(filePath);
    const title = this.extractTitle(cleanContent, filename);
    const author = this.extractAuthor(pdfData.info);

    const estimatedTime = estimateReadingTime(cleanContent);
    const tags = extractTags(cleanContent, title);
    const sections = this.extractSections(cleanContent);
    const keyPoints = this.extractKeyPoints(sections);
    const supportingEvidence = this.extractSupportingEvidence(cleanContent);
    const usefulQuotes = this.extractQuotes(cleanContent);
    const mainThesis = this.extractMainThesis(cleanContent);

    const metadata: ContentMetadata = {
      title,
      author,
      source: 'PDF Document',
      filename,
      estimatedReadingTime: estimatedTime,
      tags,
      sourceType: 'pdf',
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

  private extractTitle(content: string, filename: string): string {
    const lines = content.split('\n').filter(line => line.trim().length > 0);

    for (let i = 0; i < Math.min(10, lines.length); i++) {
      const line = lines[i].trim();
      if (
        line.length > 10 &&
        line.length < 100 &&
        !line.includes('@') &&
        !line.startsWith('http')
      ) {
        if (this.looksLikeTitle(line)) {
          return sanitizeText(line);
        }
      }
    }

    return sanitizeText(filename.replace('.pdf', '').replace(/[-_]/g, ' ')) || 'Untitled PDF';
  }

  private looksLikeTitle(text: string): boolean {
    const titleIndicators = [
      /^[A-Z][^.!?]*$/,
      /^\d+\.\s*[A-Z]/,
      /^Chapter\s+\d+/i,
      /^Section\s+\d+/i,
    ];

    return (
      titleIndicators.some(pattern => pattern.test(text.trim())) &&
      !text.toLowerCase().includes('page') &&
      !text.toLowerCase().includes('copyright')
    );
  }

  private extractAuthor(info: any): string | undefined {
    if (info && info.Author) {
      return sanitizeText(info.Author);
    }
    return undefined;
  }

  private extractSections(content: string): ContentSection[] {
    const sections: ContentSection[] = [];
    const lines = content.split('\n');

    let currentSection: ContentSection | null = null;
    let currentContent: string[] = [];

    for (const line of lines) {
      const trimmedLine = line.trim();

      if (this.isHeading(trimmedLine)) {
        if (currentSection && currentContent.length > 0) {
          currentSection.content = [sanitizeText(currentContent.join(' '))];
          sections.push(currentSection);
        }

        currentSection = {
          heading: sanitizeText(trimmedLine),
          level: this.getHeadingLevel(trimmedLine),
          content: [],
        };
        currentContent = [];
      } else if (trimmedLine.length > 0 && currentSection) {
        currentContent.push(trimmedLine);
      } else if (trimmedLine.length > 0 && !currentSection) {
        if (!currentSection) {
          currentSection = {
            heading: 'Introduction',
            level: 1,
            content: [],
          };
          currentContent = [];
        }
        currentContent.push(trimmedLine);
      }
    }

    if (currentSection && currentContent.length > 0) {
      currentSection.content = [sanitizeText(currentContent.join(' '))];
      sections.push(currentSection);
    }

    if (sections.length === 0) {
      sections.push({
        heading: 'Main Content',
        level: 1,
        content: [content],
      });
    }

    return sections;
  }

  private isHeading(line: string): boolean {
    const headingPatterns = [
      /^\d+\.\s*[A-Z]/,
      /^\d+\.\d+\s*[A-Z]/,
      /^[IVX]+\.\s*[A-Z]/i,
      /^Chapter\s+\d+/i,
      /^Section\s+\d+/i,
      /^[A-Z][A-Z\s]{2,}$/,
      /^[A-Z][a-z\s]+:$/,
    ];

    return (
      headingPatterns.some(pattern => pattern.test(line)) &&
      line.length < 100 &&
      !line.includes('http') &&
      !line.includes('@')
    );
  }

  private getHeadingLevel(heading: string): number {
    if (/^\d+\.\d+\.\d+/.test(heading)) return 3;
    if (/^\d+\.\d+/.test(heading)) return 2;
    if (/^\d+\./.test(heading)) return 1;
    if (/^Chapter/i.test(heading)) return 1;
    if (/^Section/i.test(heading)) return 2;
    return 1;
  }

  private extractKeyPoints(sections: ContentSection[]): string[] {
    const keyPoints: string[] = [];

    sections.forEach(section => {
      const content = section.content.join(' ');
      const sentences = content.split(/[.!?]+/).filter(s => s.trim().length > 20);

      const importantSentences = sentences.filter(sentence => {
        const lower = sentence.toLowerCase();
        return (
          lower.includes('important') ||
          lower.includes('key') ||
          lower.includes('crucial') ||
          lower.includes('significant') ||
          lower.includes('essential') ||
          lower.includes('main') ||
          lower.includes('primary')
        );
      });

      if (importantSentences.length > 0) {
        keyPoints.push(...importantSentences.slice(0, 2).map(s => sanitizeText(s.trim())));
      } else {
        keyPoints.push(...sentences.slice(0, 1).map(s => sanitizeText(s.trim())));
      }
    });

    return keyPoints.slice(0, 10);
  }

  private extractSupportingEvidence(content: string): string[] {
    const evidence: string[] = [];
    const sentences = content.split(/[.!?]+/).filter(s => s.trim().length > 30);

    const evidenceKeywords = [
      'study',
      'research',
      'data',
      'statistics',
      'evidence',
      'according to',
      'findings',
      'results',
      'analysis',
      'survey',
      'experiment',
      'observation',
    ];

    sentences.forEach(sentence => {
      const lower = sentence.toLowerCase();
      if (evidenceKeywords.some(keyword => lower.includes(keyword))) {
        if (sentence.length > 40 && sentence.length < 300) {
          evidence.push(sanitizeText(sentence.trim()));
        }
      }
    });

    return evidence.slice(0, 5);
  }

  private extractQuotes(content: string): string[] {
    const quotes: string[] = [];

    const quotedText = content.match(/"[^"]{20,200}"/g);
    if (quotedText) {
      quotes.push(...quotedText.slice(0, 3).map(quote => sanitizeText(quote)));
    }

    const emphasizedText = content.match(/\*[^*]{20,200}\*/g);
    if (emphasizedText) {
      quotes.push(
        ...emphasizedText.slice(0, 2).map(text => sanitizeText(`"${text.replace(/\*/g, '')}"`)),
      );
    }

    return quotes.slice(0, 3);
  }

  private extractMainThesis(content: string): string {
    const paragraphs = content
      .split('\n\n')
      .map(p => p.trim())
      .filter(p => p.length > 100);

    if (paragraphs.length > 0) {
      const firstSubstantialParagraph = paragraphs[0];
      return firstSubstantialParagraph.length > 300
        ? firstSubstantialParagraph.substring(0, 300) + '...'
        : firstSubstantialParagraph;
    }

    const sentences = content
      .split(/[.!?]+/)
      .map(s => s.trim())
      .filter(s => s.length > 50);

    if (sentences.length > 0) {
      return sentences[0].length > 300 ? sentences[0].substring(0, 300) + '...' : sentences[0];
    }

    return 'Main thesis could not be extracted from document.';
  }
}
