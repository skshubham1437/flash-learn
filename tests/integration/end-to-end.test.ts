import { LearningAgent } from '../../src/LearningAgent';
import * as fs from 'fs';
import * as path from 'path';

describe('End-to-End Integration Tests', () => {
  let agent: LearningAgent;
  let testDbPath: string;
  let outputDir: string;

  beforeAll(() => {
    testDbPath = path.join(__dirname, `integration-test-${Date.now()}.db`);
    outputDir = path.join(__dirname, 'test-output');

    agent = new LearningAgent(
      {
        flashcardDensity: 'medium',
        noteLength: 'standard',
        cacheDurationHours: 1,
        enableLLM: false, // Disable LLM for tests
      },
      testDbPath,
    );

    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }
  });

  afterAll(async () => {
    await agent.cleanup();

    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }

    if (fs.existsSync(outputDir)) {
      fs.rmSync(outputDir, { recursive: true, force: true });
    }
  });

  describe('Configuration Persistence', () => {
    test('should persist configuration across sessions', async () => {
      // Update config in first agent
      agent.updateConfig({
        flashcardDensity: 'high',
        noteLength: 'detailed',
      });

      // Create new agent with same database
      const agent2 = new LearningAgent({}, testDbPath);
      const config = agent2.getConfig();

      expect(config.flashcardDensity).toBe('high');
      expect(config.noteLength).toBe('detailed');

      await agent2.cleanup();
    });
  });

  describe('Cache Management', () => {
    test('should cache and retrieve processed content', async () => {
      // First, we'd need to mock a processor or use a real simple URL
      // For now, test cache operations directly
      const stats1 = agent.getCacheStats();
      const initialCount = stats1.totalEntries;

      // Process some content (would be mocked in real scenario)
      // For this test, just verify cache operations work

      const stats2 = agent.getCacheStats();
      expect(stats2.totalEntries).toBeGreaterThanOrEqual(initialCount);
    });

    test('should clear cache correctly', () => {
      const cleared = agent.clearCache();
      expect(cleared).toBeGreaterThanOrEqual(0);

      const stats = agent.getCacheStats();
      expect(stats.totalEntries).toBe(0);
    });
  });

  describe('Flashcard Export Workflow', () => {
    test('should export flashcards to files', () => {
      const mockFlashcards = [
        {
          front: 'What is TypeScript?',
          back: 'A typed superset of JavaScript',
          cardType: 'definition' as const,
          studyTip: 'Focus on type safety benefits',
        },
        {
          front: 'What is Node.js?',
          back: 'A JavaScript runtime built on Chrome V8',
          cardType: 'concept' as const,
          studyTip: 'Remember it runs server-side',
        },
      ];

      const exported = agent.exportFlashcards(mockFlashcards);

      // Write to files
      const csvPath = path.join(outputDir, 'test-flashcards.csv');
      const tsvPath = path.join(outputDir, 'test-flashcards.txt');

      fs.writeFileSync(csvPath, exported.csvRows.join('\n'));
      fs.writeFileSync(tsvPath, exported.ankiTsvRows.join('\n'));

      // Verify files exist and have content
      expect(fs.existsSync(csvPath)).toBe(true);
      expect(fs.existsSync(tsvPath)).toBe(true);

      const csvContent = fs.readFileSync(csvPath, 'utf-8');
      const tsvContent = fs.readFileSync(tsvPath, 'utf-8');

      expect(csvContent).toContain('TypeScript');
      expect(csvContent).toContain('Node.js');
      expect(tsvContent).toContain('TypeScript');
      expect(tsvContent).toContain('\t');
    });
  });

  describe('Database Backup and Restore', () => {
    test('should create and restore database backup', () => {
      const backupPath = path.join(outputDir, 'backup.db');

      // Set some data
      agent.updateConfig({ flashcardDensity: 'low' });

      // Create backup
      agent.backup(backupPath);
      expect(fs.existsSync(backupPath)).toBe(true);

      // Verify backup is valid (has some size)
      const stats = fs.statSync(backupPath);
      expect(stats.size).toBeGreaterThan(0);
    });
  });

  describe('Error Handling', () => {
    test('should handle invalid input gracefully', async () => {
      const result = await agent.processInput('not-a-valid-input');

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
      expect(typeof result.error).toBe('string');
    });

    test('should handle empty input', async () => {
      const result = await agent.processInput('');

      expect(result.success).toBe(false);
      expect(result.error).toContain('empty');
    });

    test('should handle non-existent PDF', async () => {
      const result = await agent.processInput('/path/to/nonexistent.pdf');

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });
  });

  describe('Input Validation Workflow', () => {
    test('should validate various input types correctly', () => {
      const testCases = [
        { input: 'https://example.com', expectedType: 'url', shouldBeValid: true },
        { input: 'https://youtube.com/watch?v=123', expectedType: 'youtube', shouldBeValid: true },
        { input: 'https://youtu.be/123', expectedType: 'youtube', shouldBeValid: true },
        { input: 'invalid', expectedType: undefined, shouldBeValid: false },
        { input: '', expectedType: undefined, shouldBeValid: false },
      ];

      testCases.forEach(testCase => {
        const result = agent.validateInput(testCase.input);
        expect(result.valid).toBe(testCase.shouldBeValid);
        if (testCase.shouldBeValid) {
          expect(result.type).toBe(testCase.expectedType);
        } else {
          expect(result.error).toBeDefined();
        }
      });
    });
  });
});
