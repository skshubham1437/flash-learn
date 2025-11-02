import { FlashcardGenerator } from '../../src/generators/FlashcardGenerator';
import { ProcessedContent, StructuredNotes, AppConfig } from '../../src/types';

describe('FlashcardGenerator', () => {
  let generator: FlashcardGenerator;
  let mockConfig: AppConfig;
  let mockProcessedContent: ProcessedContent;
  let mockNotes: StructuredNotes;

  beforeEach(() => {
    mockConfig = {
      flashcardDensity: 'medium',
      noteLength: 'standard',
      cacheDurationHours: 24,
    };

    generator = new FlashcardGenerator(mockConfig);

    mockProcessedContent = {
      metadata: {
        title: 'Test Article',
        author: 'Test Author',
        source: 'example.com',
        url: 'https://example.com/article',
        publishDate: new Date('2024-01-01'),
        estimatedReadingTime: 5,
        tags: ['test', 'article'],
        sourceType: 'url',
      },
      mainThesis: 'This is a test article about learning.',
      sections: [
        {
          heading: 'Introduction',
          level: 1,
          content: ['This is the introduction section.'],
        },
      ],
      keyPoints: [
        'Learning is important',
        'Practice makes perfect',
        'Consistency is key to mastery',
      ],
      supportingEvidence: [
        'Studies show that regular practice improves retention',
        'Research indicates spaced repetition is effective',
      ],
      usefulQuotes: ['"Practice makes perfect" - Unknown'],
      rawContent: 'Full raw content here',
    };

    mockNotes = {
      metadata: mockProcessedContent.metadata,
      summary: 'A summary of the article',
      structuredNotes: mockProcessedContent.sections,
      keyConcepts: [
        { term: 'Learning', definition: 'The acquisition of knowledge or skills' },
        {
          term: 'Spaced Repetition',
          definition:
            'A learning technique that involves reviewing material at increasing intervals',
        },
      ],
      actionableTakeaways: [
        'Set aside 30 minutes daily for practice',
        'Use flashcards for memorization',
        'Review material regularly',
      ],
      usefulQuotes: mockProcessedContent.usefulQuotes,
    };
  });

  describe('Flashcard Generation', () => {
    test('should generate flashcards with medium density', () => {
      const flashcards = generator.generateFlashcards(mockProcessedContent, mockNotes);

      expect(flashcards).toBeDefined();
      expect(flashcards.length).toBeGreaterThan(0);
      expect(flashcards.length).toBeLessThanOrEqual(10); // medium density
    });

    test('should generate different card types', () => {
      const flashcards = generator.generateFlashcards(mockProcessedContent, mockNotes);

      const cardTypes = new Set(flashcards.map(card => card.cardType));
      expect(cardTypes.size).toBeGreaterThan(1);
    });

    test('should generate definition cards from key concepts', () => {
      const flashcards = generator.generateFlashcards(mockProcessedContent, mockNotes);

      const definitionCards = flashcards.filter(card => card.cardType === 'definition');
      expect(definitionCards.length).toBeGreaterThan(0);

      const learningCard = definitionCards.find(card => card.front.includes('Learning'));
      expect(learningCard).toBeDefined();
      expect(learningCard?.back).toContain('acquisition');
    });

    test('should generate concept cards from key points', () => {
      const flashcards = generator.generateFlashcards(mockProcessedContent, mockNotes);

      const conceptCards = flashcards.filter(card => card.cardType === 'concept');
      expect(conceptCards.length).toBeGreaterThan(0);
    });

    test('should generate step-by-step cards from takeaways', () => {
      const flashcards = generator.generateFlashcards(mockProcessedContent, mockNotes);

      const stepCards = flashcards.filter(card => card.cardType === 'step-by-step');
      expect(stepCards.length).toBeGreaterThan(0);
    });

    test('should not generate duplicate flashcards', () => {
      const flashcards = generator.generateFlashcards(mockProcessedContent, mockNotes);

      const uniqueKeys = new Set(flashcards.map(card => `${card.front}|${card.back}`));
      expect(uniqueKeys.size).toBe(flashcards.length);
    });

    test('should include study tips', () => {
      const flashcards = generator.generateFlashcards(mockProcessedContent, mockNotes);

      const cardsWithTips = flashcards.filter(card => card.studyTip);
      expect(cardsWithTips.length).toBeGreaterThan(0);
    });
  });

  describe('Flashcard Export', () => {
    test('should export flashcards to CSV format', () => {
      const flashcards = generator.generateFlashcards(mockProcessedContent, mockNotes);
      const exported = generator.exportFlashcards(flashcards);

      expect(exported.csvRows).toBeDefined();
      expect(exported.csvRows.length).toBe(flashcards.length + 1); // +1 for header
      expect(exported.csvRows[0]).toContain('"Front"');
      expect(exported.csvRows[0]).toContain('"Back"');
    });

    test('should export flashcards to Anki TSV format', () => {
      const flashcards = generator.generateFlashcards(mockProcessedContent, mockNotes);
      const exported = generator.exportFlashcards(flashcards);

      expect(exported.ankiTsvRows).toBeDefined();
      expect(exported.ankiTsvRows.length).toBe(flashcards.length);
      expect(exported.ankiTsvRows[0]).toContain('\t'); // TSV separator
    });

    test('should properly escape CSV special characters', () => {
      const testFlashcards = [
        {
          front: 'What is "testing"?',
          back: 'A process with "quotes"',
          cardType: 'definition' as const,
        },
      ];

      const exported = generator.exportFlashcards(testFlashcards);
      expect(exported.csvRows[1]).toContain('""'); // Double quotes for escaping
    });

    test('should handle tabs in TSV export', () => {
      const testFlashcards = [
        {
          front: 'Question\twith\ttabs',
          back: 'Answer\twith\ttabs',
          cardType: 'definition' as const,
        },
      ];

      const exported = generator.exportFlashcards(testFlashcards);
      // Tabs should be converted to spaces
      expect(exported.ankiTsvRows[0]).not.toMatch(/Question\twith/);
    });
  });

  describe('Flashcard Density', () => {
    test('should generate fewer cards with low density', () => {
      const lowConfig = { ...mockConfig, flashcardDensity: 'low' as const };
      const lowGenerator = new FlashcardGenerator(lowConfig);

      const flashcards = lowGenerator.generateFlashcards(mockProcessedContent, mockNotes);
      expect(flashcards.length).toBeLessThanOrEqual(5);
    });

    test('should generate more cards with high density', () => {
      const highConfig = { ...mockConfig, flashcardDensity: 'high' as const };
      const highGenerator = new FlashcardGenerator(highConfig);

      const flashcards = highGenerator.generateFlashcards(mockProcessedContent, mockNotes);
      expect(flashcards.length).toBeGreaterThanOrEqual(10);
    });
  });

  describe('Export Sample', () => {
    test('should generate sample preview of flashcards', () => {
      const flashcards = generator.generateFlashcards(mockProcessedContent, mockNotes);
      const sample = generator.generateExportSample(flashcards);

      expect(sample).toContain('CSV Format');
      expect(sample).toContain('Anki TSV Format');
      expect(sample).toContain('```');
    });

    test('should handle empty flashcard array', () => {
      const sample = generator.generateExportSample([]);
      expect(sample).toContain('No flashcards generated');
    });
  });
});
