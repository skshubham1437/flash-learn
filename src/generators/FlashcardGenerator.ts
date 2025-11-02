import { ProcessedContent, StructuredNotes, Flashcard, FlashcardExport, AppConfig } from '../types';
import { getFlashcardCount } from '../config';
import { sanitizeText, truncateText } from '../utils/helpers';
import { BaseLLMClient } from '../llm';
import Ajv from 'ajv';
import logger from '../utils/logger';
import { llmHistogram } from '../api/metrics';
import { AnkiExporter } from './AnkiExporter';

export class FlashcardGenerator {
  constructor(
    private config: AppConfig,
    private llmClient?: BaseLLMClient,
  ) {}

  // synchronous generation (fallback)
  generateFlashcards(content: ProcessedContent, notes: StructuredNotes): Flashcard[] {
    const targetCount = getFlashcardCount(this.config.flashcardDensity);
    const flashcards: Flashcard[] = [];

    flashcards.push(...this.createDefinitionCards(notes.keyConcepts));
    flashcards.push(...this.createConceptCards(content.keyPoints));
    flashcards.push(...this.createClozeCards(content.supportingEvidence));
    flashcards.push(...this.createStepByStepCards(notes.actionableTakeaways));
    flashcards.push(...this.createQuoteCards(content.usefulQuotes, content.metadata.title));

    const uniqueFlashcards = this.removeDuplicates(flashcards);
    const prioritizedCards = this.prioritizeCards(uniqueFlashcards, targetCount);

    // If we didn't meet the target count, try to produce additional simple concept cards
    // by extracting extra sentences from content and notes. This is a fallback to
    // avoid returning fewer cards than requested for higher densities.
    if (prioritizedCards.length < targetCount) {
      // Build extras by creating concept-style cards from a pool of text snippets
      const pool = [...(content.keyPoints || []), ...(notes.actionableTakeaways || []), ...(content.supportingEvidence || [])]
        .join('\n')
        .split(/[\n.!?]+/)
        .map(s => s.trim())
        .filter(s => s.length > 15);

      const extras: Flashcard[] = [];
      for (let i = 0; i < pool.length && extras.length < Math.min(targetCount - prioritizedCards.length, 5); i++) {
        const txt = pool[i];
        const question = this.generateConceptQuestion(txt, i);
        if (question) {
          extras.push({ front: question, back: this.cleanAnswer(txt), cardType: 'concept', studyTip: 'Quick review' });
        } else {
          // fallback simple card
          extras.push({ front: `Explain: ${txt.split(' ').slice(0, 8).join(' ')}...`, back: txt, cardType: 'concept', studyTip: 'Quick review' });
        }
      }

      let combined = this.removeDuplicates([...prioritizedCards, ...extras]);

      // If still not enough for very high density, generate simple filler cards from rawContent sentences
      if (combined.length < Math.min(targetCount, 10)) {
        const rawSentences = (content.rawContent || '')
          .split(/[.\n!?]+/)
          .map(s => s.trim())
          .filter(Boolean);

        for (const s of rawSentences) {
          if (combined.length >= Math.min(targetCount, 10)) break;
          const front = `Explain: ${s.split(' ').slice(0, 8).join(' ')}...`;
          combined.push({ front, back: s, cardType: 'concept', studyTip: 'Quick review' });
        }
      }

      return combined.slice(0, targetCount);
    }

    return prioritizedCards.slice(0, targetCount);
  }

  // async generation that will call the LLM if available; otherwise falls back to generateFlashcards
  async generateFlashcardsAsync(
    content: ProcessedContent,
    notes: StructuredNotes,
  ): Promise<Flashcard[]> {
    const heuristic = this.generateFlashcards(content, notes);

    if (!this.llmClient) {
      return heuristic;
    }

    try {
      const promptParts: string[] = [];
      promptParts.push(
        'You are an assistant that creates concise Anki-style flashcards from content.',
      );
      promptParts.push(
        'Return a JSON array of objects with keys: front, back, cardType (one of definition|cloze|concept|step-by-step), and optional studyTip.',
      );
      promptParts.push('Do not include any extra text outside the JSON.');
      promptParts.push('\n--METADATA--');
      promptParts.push(`Title: ${content.metadata.title || ''}`);
      promptParts.push(
        `Author/Source: ${content.metadata.author || content.metadata.source || ''}`,
      );
      promptParts.push(`URL/Filename: ${content.metadata.url || content.metadata.filename || ''}`);
      promptParts.push(`Tags: ${content.metadata.tags.join(', ')}`);
      promptParts.push('\n--SUMMARY & CONTENT--');
      promptParts.push(`Main thesis: ${content.mainThesis}`);
      promptParts.push(`Key points: ${content.keyPoints.slice(0, 10).join(' || ')}`);
      promptParts.push(
        `Key concepts: ${notes.keyConcepts
          .map(k => `${k.term}: ${k.definition}`)
          .slice(0, 10)
          .join(' || ')}`,
      );
      promptParts.push(
        `Supporting evidence: ${content.supportingEvidence.slice(0, 8).join(' || ')}`,
      );
      promptParts.push(
        `Actionable takeaways: ${notes.actionableTakeaways.slice(0, 8).join(' || ')}`,
      );
      promptParts.push('\n--INSTRUCTIONS--');
      promptParts.push(
        'Generate up to ' +
          getFlashcardCount(this.config.flashcardDensity) +
          ' flashcards. Prefer definition and concept cards. Avoid trivial or malformed cards. Keep Q/A concise.',
      );

      const prompt = promptParts.join('\n');

      let response: string | undefined;
      // Time the LLM request when a histogram is available
      const llmTimer = llmHistogram && typeof llmHistogram.startTimer === 'function' ? llmHistogram.startTimer() : () => {};
      try {
        response = await this.llmClient.generate(prompt);
      } finally {
        try { llmTimer(); } catch (e) {}
      }

      // Try to parse the response as JSON. LLMs sometimes append text; attempt to extract the first JSON array found.
      let jsonText = response?.trim() || '';

      // Find first '[' and last ']' to extract array
      const firstIdx = jsonText.indexOf('[');
      const lastIdx = jsonText.lastIndexOf(']');
      if (firstIdx !== -1 && lastIdx !== -1 && lastIdx > firstIdx) {
        jsonText = jsonText.substring(firstIdx, lastIdx + 1);
      }

      let parsed: any;
      try {
        parsed = JSON.parse(jsonText);
      } catch (e) {
        parsed = null;
      }

      if (!parsed || !Array.isArray(parsed) || parsed.length === 0) {
        // No valid JSON array found from LLM response
        logger.warn({ response: jsonText }, 'LLM returned invalid JSON');
      } else {
        // Validate parsed array against JSON schema using Ajv
        const ajv = new Ajv();
        const itemSchema = {
          type: 'object',
          properties: {
            front: { type: 'string', minLength: 1 },
            back: { type: 'string', minLength: 1 },
            cardType: { type: 'string', enum: ['definition', 'cloze', 'concept', 'step-by-step'] },
            studyTip: { type: 'string' },
          },
          required: ['front', 'back'],
          additionalProperties: false,
        };

        const schema = { type: 'array', items: itemSchema, minItems: 1 };
        const validate = ajv.compile(schema as any);
        const valid = validate(parsed);

        if (valid) {
          const cards: Flashcard[] = parsed.map((item: any) => ({
            front: String(item.front).trim(),
            back: String(item.back).trim(),
            cardType: (['definition', 'cloze', 'concept', 'step-by-step'].includes(item.cardType)
              ? item.cardType
              : 'concept') as any,
            studyTip: item.studyTip ? String(item.studyTip).trim() : undefined,
          }));

          if (cards.length > 0) {
            const unique = this.removeDuplicates(cards);
            const prioritized = this.prioritizeCards(
              unique,
              getFlashcardCount(this.config.flashcardDensity),
            );
            return prioritized;
          }
        } else {
          // Schema validation failed
          logger.warn({ errors: validate.errors }, 'LLM returned JSON but failed schema validation');
        }
      }

      // No usable cards from LLM
      const strict = (this.config && this.config.llmStrict) || (this.config as any).ollamaStrict;
      if (strict) {
        throw new Error('LLM returned no usable flashcards and strict mode is enabled');
      }

      // fallback
      return heuristic;
    } catch (err) {
      // on any error, if strict mode is enabled we must not fall back
      const strict2 = (this.config && this.config.llmStrict) || (this.config as any).ollamaStrict;
      if (strict2) {
        throw err;
      }
      logger.warn({ err }, 'LLM flashcard generation failed, using heuristics');
      return heuristic;
    }
  }

  private createDefinitionCards(
    keyConcepts: Array<{ term: string; definition: string }>,
  ): Flashcard[] {
    const stopwords = new Set([
      'and',
      'or',
      'the',
      'a',
      'an',
      'of',
      'in',
      'on',
      'for',
      'to',
      'is',
      'are',
      'this',
      'that',
      'with',
      'by',
    ]);

    return keyConcepts
      .filter(concept => {
        const hasTerm = !!concept.term;
        const hasDef = !!concept.definition;
        if (!hasTerm || !hasDef) return false;
        const t = concept.term.trim();
        const d = concept.definition.trim();
        const lengthOk = t.length >= 3 && t.length <= 40 && d.length >= 10;
        const notStopword = !stopwords.has(t.toLowerCase());
        const notShortAlpha = !/^[a-z]{1,3}$/i.test(t);
        return lengthOk && notStopword && notShortAlpha;
      })
      .map(concept => ({
        front: `What is ${concept.term}?`,
        back: concept.definition,
        cardType: 'definition' as const,
        studyTip: 'Focus on understanding the core meaning and key characteristics.',
      }));
  }

  private createConceptCards(keyPoints: string[]): Flashcard[] {
    const cards: Flashcard[] = [];

    keyPoints.forEach((point, index) => {
      if (point.length < 200) {
        const question = this.generateConceptQuestion(point, index);
        if (question) {
          cards.push({
            front: question,
            back: this.cleanAnswer(point),
            cardType: 'concept',
            studyTip: 'Try to explain this concept in your own words.',
          });
        }
      }
    });

    return cards;
  }

  private createClozeCards(supportingEvidence: string[]): Flashcard[] {
    const cards: Flashcard[] = [];

    supportingEvidence.forEach(evidence => {
      const clozeCard = this.createClozeFromText(evidence);
      if (clozeCard) {
        cards.push({
          ...clozeCard,
          cardType: 'cloze',
          studyTip: 'Fill in the blanks by recalling the key information.',
        });
      }
    });

    return cards;
  }

  private createStepByStepCards(actionableTakeaways: string[]): Flashcard[] {
    const cards: Flashcard[] = [];

    if (actionableTakeaways.length >= 2) {
      const steps = actionableTakeaways
        .map((takeaway, index) => `${index + 1}. ${takeaway}`)
        .join('\n');

      cards.push({
        front: 'What are the key actionable steps from this content?',
        back: steps,
        cardType: 'step-by-step',
        studyTip: 'Review each step and consider how you can apply it practically.',
      });
    } else {
      actionableTakeaways.forEach(takeaway => {
        cards.push({
          front: 'What is one key actionable insight?',
          back: takeaway,
          cardType: 'step-by-step',
          studyTip: 'Think about when and how you would apply this in practice.',
        });
      });
    }

    return cards;
  }

  private createQuoteCards(quotes: string[], sourceTitle: string): Flashcard[] {
    return quotes.slice(0, 2).map(quote => {
      const cleanQuote = quote.replace(/^["']|["']$/g, '');
      return {
        front: `Complete this quote from "${sourceTitle}": "${cleanQuote.substring(0, cleanQuote.length / 2)}..."`,
        back: cleanQuote,
        cardType: 'concept' as const,
        studyTip: 'Consider the context and meaning behind this quote.',
      };
    });
  }

  private generateConceptQuestion(keyPoint: string, index: number): string | null {
    const questionStarters = [
      'What is the main idea about',
      'How would you explain',
      'What does this mean:',
      'According to the content, what is',
      'What key point is made about',
    ];

    const words = keyPoint.split(' ').slice(0, 8);
    const shortPhrase = words.join(' ');

    if (shortPhrase.length < 10) return null;

    const starter = questionStarters[index % questionStarters.length];
    const mainSubject = this.extractMainSubject(keyPoint);

    if (mainSubject) {
      return `${starter} ${mainSubject}?`;
    }

    return null;
  }

  private extractMainSubject(text: string): string | null {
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
      'do',
      'does',
      'did',
    ]);

    const cleaned = text
      .replace(/[^a-zA-Z\s]/g, ' ')
      .split(/\s+/)
      .filter(w => w && w.length > 3 && !stopwords.has(w.toLowerCase()));

    if (cleaned.length === 0) return null;

    // prefer multi-word subjects if available (two-word noun phrases)
    for (let i = 0; i < cleaned.length - 1; i++) {
      const candidate = `${cleaned[i]} ${cleaned[i + 1]}`;
      if (candidate.length > 4 && candidate.length < 30) return candidate.toLowerCase();
    }

    return cleaned[0].toLowerCase();
  }

  private createClozeFromText(text: string): { front: string; back: string } | null {
    const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 20);

    if (sentences.length === 0) return null;

    const sentence = sentences[0].trim();
    const words = sentence.split(' ');

    if (words.length < 5) return null;

    const keyWordIndex = this.findBestClozePosition(words);
    if (keyWordIndex === -1) return null;

    const keyWord = words[keyWordIndex];
    const clozeText = words
      .map((word, index) => (index === keyWordIndex ? '______' : word))
      .join(' ');

    return {
      front: `Fill in the blank: ${clozeText}`,
      back: `${keyWord} (Complete: ${sentence})`,
    };
  }

  private findBestClozePosition(words: string[]): number {
    const commonWords = new Set([
      'the',
      'a',
      'an',
      'and',
      'or',
      'but',
      'in',
      'on',
      'at',
      'to',
      'for',
      'of',
      'with',
      'by',
      'is',
      'are',
      'was',
      'were',
      'be',
      'been',
      'have',
      'has',
      'had',
      'do',
      'does',
      'did',
      'will',
      'would',
      'could',
      'should',
      'may',
      'might',
      'can',
      'this',
      'that',
      'these',
      'those',
      'some',
      'any',
    ]);

    for (let i = 1; i < words.length - 1; i++) {
      const word = words[i].toLowerCase().replace(/[^\w]/g, '');
      if (word.length > 3 && !commonWords.has(word)) {
        return i;
      }
    }

    return -1;
  }

  private cleanAnswer(text: string): string {
    let cleaned = text.trim();

    if (cleaned.length > 150) {
      cleaned = truncateText(cleaned, 150);
    }

    if (!cleaned.endsWith('.') && !cleaned.endsWith('!') && !cleaned.endsWith('?')) {
      cleaned += '.';
    }

    return sanitizeText(cleaned);
  }

  private removeDuplicates(flashcards: Flashcard[]): Flashcard[] {
    const seen = new Set<string>();
    return flashcards.filter(card => {
      const key = `${card.front}|${card.back}`;
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    });
  }

  private prioritizeCards(flashcards: Flashcard[], targetCount: number): Flashcard[] {
    const priorityOrder = ['definition', 'concept', 'step-by-step', 'cloze'];

    flashcards.sort((a, b) => {
      const aPriority = priorityOrder.indexOf(a.cardType);
      const bPriority = priorityOrder.indexOf(b.cardType);

      if (aPriority !== bPriority) {
        return aPriority - bPriority;
      }

      return a.front.length - b.front.length;
    });

    const balanced: Flashcard[] = [];
    const typeCount: Record<string, number> = {};
    const maxPerType = Math.max(1, Math.ceil(targetCount / priorityOrder.length));

    for (const card of flashcards) {
      const currentCount = typeCount[card.cardType] || 0;
      if (currentCount < maxPerType && balanced.length < targetCount) {
        balanced.push(card);
        typeCount[card.cardType] = currentCount + 1;
      }
    }

    // Fill remaining slots if needed
    let idx = 0;
    while (balanced.length < targetCount && idx < flashcards.length) {
      const card = flashcards[idx++];
      if (!balanced.includes(card)) {
        balanced.push(card);
      }
    }

    return balanced.slice(0, targetCount);
  }

  exportFlashcards(flashcards: Flashcard[]): FlashcardExport {
    const csvRows: string[] = [];
    const ankiTsvRows: string[] = [];

    csvRows.push('"Front","Back","Type","Study Tip"');

    flashcards.forEach(card => {
      const csvRow = `"${this.escapeCsv(card.front)}","${this.escapeCsv(card.back)}","${card.cardType}","${this.escapeCsv(card.studyTip || '')}"`;
      csvRows.push(csvRow);

      const tsvRow = `${this.escapeTsv(card.front)}\t${this.escapeTsv(card.back)}`;
      ankiTsvRows.push(tsvRow);
    });

    return {
      csvRows,
      ankiTsvRows,
    };
  }

  /**
   * Export flashcards as .apkg file (Anki package)
   * @param flashcards Array of flashcards to export
   * @param outputPath Path where the .apkg file should be saved
   * @param deckName Name of the Anki deck (optional)
   */
  async exportToApkg(
    flashcards: Flashcard[],
    outputPath: string,
    deckName?: string
  ): Promise<void> {
    const exporter = new AnkiExporter();
    await exporter.generateApkg(flashcards, outputPath, deckName);
  }

  private escapeCsv(text: string): string {
    return (text || '').replace(/"/g, '""');
  }

  private escapeTsv(text: string): string {
    return (text || '').replace(/\t/g, ' ').replace(/\n/g, ' ');
  }

  generateExportSample(flashcards: Flashcard[]): string {
    if (!flashcards || flashcards.length === 0) return 'No flashcards generated.';

    const sample = flashcards.slice(0, 2);
    let output = '## Sample Flashcards\n\n';

    output += '### CSV Format\n';
    output += '```csv\n';
    output += '"Front","Back","Type","Study Tip"\n';
    sample.forEach(card => {
      output += `"${this.escapeCsv(card.front)}","${this.escapeCsv(card.back)}","${card.cardType}","${this.escapeCsv(card.studyTip || '')}"\n`;
    });
    output += '```\n\n';

    output += '### Anki TSV Format\n';
    output += '```\n';
    sample.forEach(card => {
      output += `${this.escapeTsv(card.front)}\t${this.escapeTsv(card.back)}\n`;
    });
    output += '```\n';

    return output;
  }
}
