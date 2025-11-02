import { DatabaseManager } from '../../src/database';
import * as fs from 'fs';
import * as path from 'path';

describe('DatabaseManager', () => {
  let db: DatabaseManager;
  let testDbPath: string;

  beforeEach(() => {
    testDbPath = path.join(__dirname, `test-${Date.now()}.db`);
    db = new DatabaseManager(testDbPath);
  });

  afterEach(() => {
    db.close();
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
  });

  describe('Cache Management', () => {
    test('should set and get cached content', () => {
      const url = 'https://example.com';
      const hash = 'abc123';
      const content = JSON.stringify({ title: 'Test' });

      db.setCachedContent(url, hash, content, 24);
      const cached = db.getCachedContent(url);

      expect(cached).toBe(content);
    });

    test('should return null for non-existent cache', () => {
      const cached = db.getCachedContent('https://nonexistent.com');
      expect(cached).toBeNull();
    });

    test('should return null for expired cache', () => {
      const url = 'https://example.com';
      const hash = 'abc123';
      const content = JSON.stringify({ title: 'Test' });

      // Set cache with 0 hours duration (immediately expired)
      db.setCachedContent(url, hash, content, 0);

      const cached = db.getCachedContent(url);
      expect(cached).toBeNull();
    });

    test('should clear all cache', () => {
      db.setCachedContent('https://example1.com', 'hash1', 'content1', 24);
      db.setCachedContent('https://example2.com', 'hash2', 'content2', 24);

      const cleared = db.clearAllCache();
      expect(cleared).toBe(2);

      const stats = db.getCacheStats();
      expect(stats.totalEntries).toBe(0);
    });

    test('should clear only expired cache', () => {
      db.setCachedContent('https://example1.com', 'hash1', 'content1', 0); // expired
      db.setCachedContent('https://example2.com', 'hash2', 'content2', 24); // not expired

      const cleared = db.clearExpiredCache();
      expect(cleared).toBe(1);

      const stats = db.getCacheStats();
      expect(stats.totalEntries).toBe(1);
    });

    test('should return correct cache statistics', () => {
      db.setCachedContent('https://example1.com', 'hash1', 'content1', 24);
      db.setCachedContent('https://example2.com', 'hash2', 'content2', 0);

      const stats = db.getCacheStats();
      expect(stats.totalEntries).toBe(2);
      expect(stats.expiredEntries).toBe(1);
      expect(stats.totalSize).toBeGreaterThan(0);
    });
  });

  describe('Configuration Management', () => {
    test('should set and get config value', () => {
      db.setConfig('testKey', 'testValue');
      const value = db.getConfig('testKey');
      expect(value).toBe('testValue');
    });

    test('should return null for non-existent config', () => {
      const value = db.getConfig('nonExistentKey');
      expect(value).toBeNull();
    });

    test('should get all config values', () => {
      db.setConfig('key1', 'value1');
      db.setConfig('key2', 'value2');

      const allConfig = db.getAllConfig();
      expect(allConfig).toEqual({
        key1: 'value1',
        key2: 'value2',
      });
    });

    test('should save and load app config', () => {
      const config = {
        flashcardDensity: 'high' as const,
        noteLength: 'detailed' as const,
        cacheDurationHours: 48,
      };

      db.saveAppConfig(config);
      const loaded = db.loadAppConfig();

      expect(loaded.flashcardDensity).toBe('high');
      expect(loaded.noteLength).toBe('detailed');
      expect(loaded.cacheDurationHours).toBe(48);
    });
  });

  describe('Content Hash', () => {
    test('should generate consistent hash for same content', () => {
      const content = 'test content';
      const hash1 = db.generateContentHash(content);
      const hash2 = db.generateContentHash(content);

      expect(hash1).toBe(hash2);
    });

    test('should generate different hash for different content', () => {
      const hash1 = db.generateContentHash('content1');
      const hash2 = db.generateContentHash('content2');

      expect(hash1).not.toBe(hash2);
    });
  });

  describe('Database Operations', () => {
    test('should create backup', () => {
      const backupPath = path.join(__dirname, `backup-${Date.now()}.db`);

      db.setConfig('test', 'value');
      db.backup(backupPath);

      expect(fs.existsSync(backupPath)).toBe(true);

      // Clean up
      fs.unlinkSync(backupPath);
    });

    test('should run vacuum without errors', () => {
      expect(() => db.vacuum()).not.toThrow();
    });
  });
});
