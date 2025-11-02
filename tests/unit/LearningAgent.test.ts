import { LearningAgent } from '../../src/LearningAgent';
import * as fs from 'fs';
import * as path from 'path';

describe('LearningAgent', () => {
  let agent: LearningAgent;
  let testDbPath: string;

  beforeEach(() => {
    testDbPath = path.join(__dirname, `test-agent-${Date.now()}.db`);
    agent = new LearningAgent(
      {
        flashcardDensity: 'medium',
        noteLength: 'standard',
        cacheDurationHours: 24,
      },
      testDbPath,
    );
  });

  afterEach(async () => {
    await agent.cleanup();
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
  });

  describe('Input Validation', () => {
    test('should validate URL input', () => {
      const result = agent.validateInput('https://example.com');
      expect(result.valid).toBe(true);
      expect(result.type).toBe('url');
    });

    test('should validate YouTube URL', () => {
      const result = agent.validateInput('https://youtube.com/watch?v=test');
      expect(result.valid).toBe(true);
      expect(result.type).toBe('youtube');
    });

    test('should reject empty input', () => {
      const result = agent.validateInput('');
      expect(result.valid).toBe(false);
      expect(result.error).toContain('empty');
    });

    test('should reject invalid input', () => {
      const result = agent.validateInput('not-a-valid-input');
      expect(result.valid).toBe(false);
      expect(result.error).toBeDefined();
    });

    test('should reject non-existent PDF file', () => {
      const result = agent.validateInput('/path/to/nonexistent.pdf');
      expect(result.valid).toBe(false);
      expect(result.error).toContain('not found');
    });
  });

  describe('Configuration Management', () => {
    test('should get current config', () => {
      const config = agent.getConfig();
      expect(config.flashcardDensity).toBe('medium');
      expect(config.noteLength).toBe('standard');
    });

    test('should update config', () => {
      agent.updateConfig({ flashcardDensity: 'high' });
      const config = agent.getConfig();
      expect(config.flashcardDensity).toBe('high');
    });

    test('should persist config updates', () => {
      agent.updateConfig({
        flashcardDensity: 'low',
        noteLength: 'brief',
      });

      // Create new agent with same DB
      const agent2 = new LearningAgent({}, testDbPath);
      const config = agent2.getConfig();

      expect(config.flashcardDensity).toBe('low');
      expect(config.noteLength).toBe('brief');

      agent2.cleanup();
    });
  });

  describe('Cache Operations', () => {
    test('should clear cache', () => {
      const cleared = agent.clearCache();
      expect(cleared).toBeGreaterThanOrEqual(0);
    });

    test('should clear expired cache', () => {
      const cleared = agent.clearExpiredCache();
      expect(cleared).toBeGreaterThanOrEqual(0);
    });

    test('should get cache stats', () => {
      const stats = agent.getCacheStats();
      expect(stats).toHaveProperty('totalEntries');
      expect(stats).toHaveProperty('expiredEntries');
      expect(stats).toHaveProperty('totalSize');
    });
  });

  describe('Flashcard Export', () => {
    test('should export flashcards to CSV and TSV', () => {
      const flashcards = [
        {
          front: 'What is TypeScript?',
          back: 'A typed superset of JavaScript',
          cardType: 'definition' as const,
        },
        {
          front: 'What is Node.js?',
          back: 'A JavaScript runtime',
          cardType: 'concept' as const,
        },
      ];

      const exported = agent.exportFlashcards(flashcards);

      expect(exported.csvRows).toHaveLength(3); // header + 2 cards
      expect(exported.ankiTsvRows).toHaveLength(2);
      expect(exported.csvRows[0]).toContain('Front');
      expect(exported.csvRows[1]).toContain('TypeScript');
    });

    test('should generate flashcard sample', () => {
      const flashcards = [
        {
          front: 'Test question',
          back: 'Test answer',
          cardType: 'definition' as const,
        },
      ];

      const sample = agent.generateFlashcardSample(flashcards);

      expect(sample).toContain('CSV Format');
      expect(sample).toContain('Anki TSV Format');
      expect(sample).toContain('Test question');
    });
  });

  describe('Backup', () => {
    test('should create database backup', () => {
      const backupPath = path.join(__dirname, `backup-agent-${Date.now()}.db`);

      expect(() => agent.backup(backupPath)).not.toThrow();
      expect(fs.existsSync(backupPath)).toBe(true);

      // Clean up
      fs.unlinkSync(backupPath);
    });
  });

  describe('Process Input', () => {
    test('should return error for invalid input', async () => {
      const result = await agent.processInput('invalid-input');
      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });

    // Note: Actual processing tests would require mocking external services
    // or using integration tests with real content
  });
});
