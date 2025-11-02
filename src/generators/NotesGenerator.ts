import { ProcessedContent, StructuredNotes, KeyConcept, ContentSection, AppConfig } from '../types';
import { getNoteLengthLimits } from '../config';
import { sanitizeText } from '../utils/helpers';

export class NotesGenerator {
  constructor(private config: AppConfig) {}

  generateNotes(content: ProcessedContent): StructuredNotes {
    const limits = getNoteLengthLimits(this.config.noteLength);

    const summary = this.generateSummary(content, limits.summary);
    const structuredNotes = this.generateStructuredNotes(content.sections, limits.notes);
    const keyConcepts = this.extractKeyConcepts(content);
    const actionableTakeaways = this.generateActionableTakeaways(content);

    return {
      metadata: content.metadata,
      summary,
      structuredNotes,
      keyConcepts,
      actionableTakeaways,
      usefulQuotes: content.usefulQuotes,
    };
  }

  private generateSummary(content: ProcessedContent, maxWords: number): string {
    let summary = `${content.mainThesis} `;

    const additionalPoints = content.keyPoints
      .slice(0, 3)
      .map(point => this.shortenSentence(point))
      .join(' ');

    summary += additionalPoints;

    if (content.supportingEvidence.length > 0) {
      summary += ` The content is supported by ${content.supportingEvidence.length} pieces of evidence, including examples and research findings.`;
    }

    const wordCount = summary.split(' ').length;
    if (wordCount > maxWords) {
      const words = summary.split(' ').slice(0, maxWords);
      summary = words.join(' ');
      if (!summary.endsWith('.')) {
        summary = summary.substring(0, summary.lastIndexOf('.') + 1);
      }
    }

    return sanitizeText(summary) || 'Summary could not be generated.';
  }

  private generateStructuredNotes(
    sections: ContentSection[],
    maxSections: number,
  ): ContentSection[] {
    const limitedSections = sections.slice(0, maxSections);

    return limitedSections.map(section => ({
      ...section,
      content: section.content.map(content => {
        const bulletPoints = this.convertToBulletPoints(content);
        return bulletPoints.slice(0, 5).join('\n');
      }),
    }));
  }

  private convertToBulletPoints(content: string): string[] {
    const sentences = content
      .split(/[.!?]+/)
      .map(s => s.trim())
      .filter(s => s.length > 20);

    return sentences.slice(0, 5).map(sentence => {
      const shortened = this.shortenSentence(sentence);
      return `• ${shortened}`;
    });
  }

  private shortenSentence(sentence: string): string {
    const maxLength = 100;
    if (sentence.length <= maxLength) {
      return sentence.trim();
    }

    const words = sentence.split(' ');
    let shortened = '';
    for (const word of words) {
      if ((shortened + ' ' + word).length <= maxLength - 3) {
        shortened += (shortened ? ' ' : '') + word;
      } else {
        break;
      }
    }

    return shortened + (shortened.length < sentence.length ? '...' : '');
  }

  private extractKeyConcepts(content: ProcessedContent): KeyConcept[] {
    const concepts: KeyConcept[] = [];
    const allText = content.rawContent.toLowerCase();

    // basic stopwords to avoid capturing common words as terms
    const stopwords = new Set([
      'the',
      'and',
      'or',
      'but',
      'for',
      'are',
      'this',
      'that',
      'with',
      'from',
      'they',
      'have',
      'been',
      'said',
      'each',
      'which',
      'their',
      'time',
      'will',
      'about',
      'would',
      'there',
      'could',
      'other',
      'more',
      'very',
      'what',
      'know',
      'just',
      'first',
      'into',
      'over',
      'think',
      'also',
      'your',
      'work',
      'life',
      'only',
      'new',
      'years',
      'way',
      'may',
      'says',
      'most',
      'people',
      'after',
      'back',
      'good',
      'well',
      'where',
      'much',
      'some',
      'take',
      'than',
      'them',
      'is',
      'in',
      'of',
      'on',
      'by',
      'to',
      'as',
      'be',
      'it',
      'its',
    ]);

    // capture multi-word terms like "event loop" or "machine learning"
    const conceptPatterns = [
      /([A-Za-z][A-Za-z\s\-]{2,40}?)\s+(?:is|are|refers? to|means?|:|defined as)\s+([^.!?]{20,120})/gi,
      /define\s+([A-Za-z][A-Za-z\s\-]{2,40}?)\s+as\s+([^.!?]{10,120})/gi,
    ];

    conceptPatterns.forEach(pattern => {
      let match: RegExpExecArray | null;
      while ((match = pattern.exec(allText)) !== null && concepts.length < 8) {
        let term = match[1] || '';
        let definition = match[2] || '';

        term = this.cleanTerm(term);
        definition = this.cleanDefinition(definition);

        // basic sanity checks
        if (!term || term.length < 3 || term.length > 40) continue;
        const termKey = term.toLowerCase();
        if (stopwords.has(termKey)) continue;
        if (!definition || definition.length < 20 || definition.length > 300) continue;
        if (definition.toLowerCase().includes('important concept')) continue;

        if (!concepts.some(c => c.term.toLowerCase() === termKey)) {
          concepts.push({
            term: this.capitalizeFirst(term),
            definition: this.capitalizeFirst(definition),
          });
        }
      }
    });

    if (concepts.length < 3) {
      const importantTerms = this.extractImportantTerms(content.keyPoints);
      importantTerms.forEach(term => {
        const cleaned = term.replace(/[^a-zA-Z\s\-]/g, '').trim();
        if (
          concepts.length < 8 &&
          cleaned.length >= 3 &&
          !stopwords.has(cleaned.toLowerCase()) &&
          !concepts.some(c => c.term.toLowerCase() === cleaned.toLowerCase())
        ) {
          concepts.push({
            term: this.capitalizeFirst(cleaned),
            definition: 'Important concept mentioned in the content.',
          });
        }
      });
    }

    return concepts;
  }

  private cleanTerm(term: string): string {
    if (!term) return term;
    // Split on common list separators (and, comma, slash, ampersand) and pick the first good piece
    const pieces = term
      .split(/\band\b|,|\/|&/i)
      .map(p => p.trim())
      .filter(p => p.length > 0);
    let primary = pieces.length > 0 ? pieces[0] : term;
    primary = primary
      .replace(/[^a-zA-Z\s\-]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    return primary;
  }

  private cleanDefinition(definition: string): string {
    return definition.replace(/^\s*[^\w]*\s*/, '').trim();
  }

  private capitalizeFirst(text: string): string {
    if (!text) return text;
    return text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();
  }

  private extractImportantTerms(keyPoints: string[]): string[] {
    const allText = keyPoints.join(' ').toLowerCase();

    const words = allText
      .split(/\s+/)
      .filter(word => word.length > 4 && word.length < 20)
      .filter(word => /^[a-z]+$/i.test(word));

    const wordFreq: { [key: string]: number } = {};
    words.forEach(word => {
      wordFreq[word] = (wordFreq[word] || 0) + 1;
    });

    const sortedWords = Object.entries(wordFreq)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 5);

    return sortedWords.map(([word]) => word);
  }

  private generateActionableTakeaways(content: ProcessedContent): string[] {
    const takeaways: string[] = [];

    const actionKeywords = [
      'should',
      'must',
      'need to',
      'important to',
      'remember to',
      'consider',
      'ensure',
      'make sure',
      'avoid',
      'implement',
      'use',
      'apply',
      'practice',
      'focus on',
      'prioritize',
    ];

    const allContent = [...content.keyPoints, ...content.supportingEvidence, content.mainThesis];

    allContent.forEach(text => {
      const sentences = text.split(/[.!?]+/).map(s => s.trim());

      sentences.forEach(sentence => {
        const lowerSentence = sentence.toLowerCase();
        if (actionKeywords.some(keyword => lowerSentence.includes(keyword))) {
          if (sentence.length > 20 && sentence.length < 150) {
            let actionable = sentence;

            if (
              !actionable.toLowerCase().startsWith('you ') &&
              !actionable.toLowerCase().startsWith('one ') &&
              !actionable.toLowerCase().includes('should')
            ) {
              actionable = 'Consider: ' + actionable.toLowerCase();
            }

            if (actionable.length > 100) {
              actionable = this.shortenSentence(actionable);
            }

            takeaways.push(this.capitalizeFirst(actionable));
          }
        }
      });
    });

    if (takeaways.length === 0) {
      content.keyPoints.slice(0, 3).forEach(point => {
        const actionable = `Apply: ${this.shortenSentence(point)}`;
        takeaways.push(actionable);
      });
    }

    return takeaways.slice(0, 5);
  }

  generateNotionBlock(notes: StructuredNotes): string {
    const metadata = notes.metadata;
    let block = '';

    block += '## Metadata\n';
    block += `**Source Type**: ${metadata.sourceType}\n`;
    block += `**Title**: ${metadata.title}\n`;
    if (metadata.author) block += `**Author**: ${metadata.author}\n`;
    if (metadata.url) block += `**URL**: ${metadata.url}\n`;
    if (metadata.filename) block += `**Filename**: ${metadata.filename}\n`;
    if (metadata.publishDate) block += `**Date**: ${metadata.publishDate.toDateString()}\n`;
    if (metadata.estimatedReadingTime)
      block += `**Reading Time**: ${metadata.estimatedReadingTime} min\n`;
    if (metadata.estimatedDuration) block += `**Duration**: ${metadata.estimatedDuration} min\n`;
    block += `**Tags**: ${metadata.tags.join(', ')}\n\n`;

    block += '## Summary\n';
    block += `${notes.summary}\n\n`;

    block += '## Structured Notes\n';
    notes.structuredNotes.forEach(section => {
      const headerLevel = '#'.repeat(section.level + 2);
      block += `${headerLevel} ${section.heading}\n`;
      section.content.forEach(content => {
        block += `${content}\n`;
      });
      block += '\n';
    });

    if (notes.keyConcepts.length > 0) {
      block += '## Key Concepts\n';
      notes.keyConcepts.forEach(concept => {
        block += `**${concept.term}** — ${concept.definition}\n`;
      });
      block += '\n';
    }

    if (notes.actionableTakeaways.length > 0) {
      block += '## Actionable Takeaways\n';
      notes.actionableTakeaways.forEach((takeaway, index) => {
        block += `${index + 1}. ${takeaway}\n`;
      });
      block += '\n';
    }

    if (notes.usefulQuotes.length > 0) {
      block += '## Useful Quotes\n';
      notes.usefulQuotes.forEach(quote => {
        block += `> ${quote}\n`;
      });
    }

    return block;
  }
}
