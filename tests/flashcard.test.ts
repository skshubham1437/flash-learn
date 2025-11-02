import { FlashcardGenerator } from '../src/generators/FlashcardGenerator';
import { AppConfig, ProcessedContent, StructuredNotes } from '../src/types';

// Minimal fixtures
const processedContent: ProcessedContent = {
  metadata: {
    title: 'Test Article',
    author: 'Tester',
    source: 'example.com',
    url: 'https://example.com/test',
    tags: ['test'],
    sourceType: 'url',
  } as any,
  mainThesis: 'This is the main thesis of the test article.',
  sections: [],
  keyPoints: ['Key point one about testing.', 'Key point two about behavior.'],
  supportingEvidence: ['A study showed X.', 'Data suggests Y.'],
  usefulQuotes: ['"Test quote"'],
  rawContent: 'Test content',
};

const notes: StructuredNotes = {
  metadata: processedContent.metadata,
  summary: 'Short summary',
  structuredNotes: [],
  keyConcepts: [{ term: 'TestTerm', definition: 'A definition for test term.' }],
  actionableTakeaways: ['Do this'],
  usefulQuotes: processedContent.usefulQuotes,
};

class MockOllamaSuccess {
  async generate(_prompt: string) {
    return JSON.stringify([
      {
        front: 'What is TestTerm?',
        back: 'A definition for test term.',
        cardType: 'definition',
        studyTip: 'Remember the term.',
      },
    ]);
  }
}

class MockOllamaInvalid {
  async generate(_prompt: string) {
    return 'I am a model but I will not return JSON.';
  }
}

describe('FlashcardGenerator (LLM integration)', () => {
  test('returns LLM-provided cards when Ollama returns valid JSON', async () => {
    const config: AppConfig = {
      flashcardDensity: 'medium',
      noteLength: 'standard',
      cacheDurationHours: 24,
    };

    const gen = new FlashcardGenerator(config, new MockOllamaSuccess() as any);
    const cards = await gen.generateFlashcardsAsync(processedContent, notes);

    expect(Array.isArray(cards)).toBe(true);
    expect(cards.length).toBe(1);
    expect(cards[0].front).toContain('TestTerm');
  });

  test('falls back to heuristics when Ollama returns invalid response', async () => {
    const config: AppConfig = {
      flashcardDensity: 'medium',
      noteLength: 'standard',
      cacheDurationHours: 24,
    };

    const gen = new FlashcardGenerator(config, new MockOllamaInvalid() as any);
    const cards = await gen.generateFlashcardsAsync(processedContent, notes);

    expect(Array.isArray(cards)).toBe(true);
    expect(cards.length).toBeGreaterThanOrEqual(1);
  });

  test('throws when Ollama returns invalid data and strict mode is enabled', async () => {
    const config: AppConfig = {
      flashcardDensity: 'medium',
      noteLength: 'standard',
      cacheDurationHours: 24,
      enableLLM: true,
      ollamaStrict: true,
    } as any;

    const gen = new FlashcardGenerator(config, new MockOllamaInvalid() as any);

    await expect(gen.generateFlashcardsAsync(processedContent, notes)).rejects.toBeTruthy();
  });
});
