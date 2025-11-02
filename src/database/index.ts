import Database from 'better-sqlite3';
import * as path from 'path';
import * as fs from 'fs';
import { AppConfig } from '../types';
import { cacheHitCounter, cacheMissCounter } from '../api/metrics';

/** Represents a configuration key-value pair in the database */
interface ConfigEntry {
  key: string;
  value: string;
}

/**
 * DatabaseManager handles all SQLite database operations for Flash-Learn.
 *
 * Responsibilities:
 * - Content caching with expiration
 * - Application configuration persistence
 * - Database backup and maintenance
 * - Cache statistics and cleanup
 *
 * The database uses two tables:
 * - `cache`: Stores processed content with expiration timestamps
 * - `config`: Stores application configuration as key-value pairs
 *
 * @example
 * ```typescript
 * const db = new DatabaseManager('./my-db.db');
 * db.setCachedContent(url, hash, content, 24);
 * const cached = db.getCachedContent(url);
 * ```
 */
export class DatabaseManager {
  private db: Database.Database;
  private dbPath: string;

  /**
   * Creates a new DatabaseManager instance.
   *
   * @param dbPath - Optional path to SQLite database file (defaults to ./flash-learn.db)
   */
  constructor(dbPath?: string) {
    this.dbPath = dbPath || path.join(process.cwd(), 'flash-learn.db');
    this.ensureDirectoryExists();
    this.db = new Database(this.dbPath);
    this.initializeTables();
  }

  /**
   * Ensures the database directory exists, creating it if necessary.
   * @private
   */
  private ensureDirectoryExists(): void {
    const dir = path.dirname(this.dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  /**
   * Initializes database tables and indexes if they don't exist.
   * @private
   */
  private initializeTables(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS cache (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        url TEXT UNIQUE NOT NULL,
        content_hash TEXT NOT NULL,
        processed_content TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS config (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_cache_url ON cache(url);
      CREATE INDEX IF NOT EXISTS idx_cache_expires ON cache(expires_at);
    `);
  }

  /**
   * Retrieves cached content for a given URL if it exists and hasn't expired.
   *
   * @param url - The URL to look up in the cache
   * @returns The cached processed content as JSON string, or null if not found/expired
   */
  getCachedContent(url: string): string | null {
    const stmt = this.db.prepare(`
      SELECT processed_content, expires_at
      FROM cache
      WHERE url = ? AND expires_at > ?
    `);

    const result = stmt.get(url, Date.now()) as
      | { processed_content: string; expires_at: number }
      | undefined;

    if (result) {
      try { cacheHitCounter.inc(1); } catch (e) {}
      return result.processed_content;
    }

    try { cacheMissCounter.inc(1); } catch (e) {}
    return null;
  }

  /**
   * Stores or updates cached content for a URL with expiration.
   *
   * @param url - The URL to cache content for
   * @param contentHash - SHA-256 hash of the content for change detection
   * @param processedContent - The processed content as JSON string
   * @param cacheDurationHours - Hours until cache expires (default: 24)
   */
  setCachedContent(
    url: string,
    contentHash: string,
    processedContent: string,
    cacheDurationHours: number = 24,
  ): void {
    const now = Date.now();
    const expiresAt = now + cacheDurationHours * 60 * 60 * 1000;

    const stmt = this.db.prepare(`
      INSERT OR REPLACE INTO cache (url, content_hash, processed_content, created_at, expires_at)
      VALUES (?, ?, ?, ?, ?)
    `);

    stmt.run(url, contentHash, processedContent, now, expiresAt);
  }

  /**
   * Removes all expired cache entries from the database.
   *
   * @returns Number of cache entries removed
   */
  clearExpiredCache(): number {
    const stmt = this.db.prepare('DELETE FROM cache WHERE expires_at <= ?');
    const result = stmt.run(Date.now());
    return result.changes;
  }

  /**
   * Removes all cache entries from the database.
   *
   * @returns Number of cache entries removed
   */
  clearAllCache(): number {
    // Intentionally deletes ALL rows from the cache table. This is the expected
    // behavior for `clearAllCache()` (used by CLI/test flows). The analyzer warns
    // about a DELETE without WHERE; this method purposely clears the full table.
    const stmt = this.db.prepare('DELETE FROM cache');
    const result = stmt.run();
    return result.changes;
  }

  /**
   * Retrieves a configuration value by key.
   *
   * @param key - Configuration key to retrieve
   * @returns Configuration value or null if not found
   */
  getConfig(key: string): string | null {
    const stmt = this.db.prepare('SELECT value FROM config WHERE key = ?');
    const result = stmt.get(key) as { value: string } | undefined;
    return result ? result.value : null;
  }

  /**
   * Sets or updates a configuration value.
   *
   * @param key - Configuration key
   * @param value - Configuration value
   */
  setConfig(key: string, value: string): void {
    const stmt = this.db.prepare('INSERT OR REPLACE INTO config (key, value) VALUES (?, ?)');
    stmt.run(key, value);
  }

  /**
   * Retrieves all configuration values as a key-value object.
   *
   * @returns Object containing all configuration key-value pairs
   */
  getAllConfig(): Record<string, string> {
    const stmt = this.db.prepare('SELECT key, value FROM config');
    const results = stmt.all() as ConfigEntry[];

    const config: Record<string, string> = {};
    results.forEach(row => {
      config[row.key] = row.value;
    });

    return config;
  }

  /**
   * Loads application configuration from database and converts to AppConfig format.
   *
   * @returns Partial AppConfig object with values from database
   */
  loadAppConfig(): Partial<AppConfig> {
    const config: Partial<AppConfig> = {};

    const flashcardDensity = this.getConfig('flashcardDensity');
    if (flashcardDensity) {
      config.flashcardDensity = flashcardDensity as 'low' | 'medium' | 'high';
    }

    const noteLength = this.getConfig('noteLength');
    if (noteLength) {
      config.noteLength = noteLength as 'brief' | 'standard' | 'detailed';
    }

    const notionApiKey = this.getConfig('notionApiKey');
    if (notionApiKey) {
      config.notionApiKey = notionApiKey;
    }

    const notionDatabaseId = this.getConfig('notionDatabaseId');
    if (notionDatabaseId) {
      config.notionDatabaseId = notionDatabaseId;
    }

    const cacheDurationHours = this.getConfig('cacheDurationHours');
    if (cacheDurationHours) {
      config.cacheDurationHours = parseInt(cacheDurationHours, 10);
    }

    return config;
  }

  /**
   * Saves application configuration to database.
   *
   * @param config - Partial AppConfig object with values to save
   */
  saveAppConfig(config: Partial<AppConfig>): void {
    if (config.flashcardDensity) {
      this.setConfig('flashcardDensity', config.flashcardDensity);
    }

    if (config.noteLength) {
      this.setConfig('noteLength', config.noteLength);
    }

    if (config.notionApiKey) {
      this.setConfig('notionApiKey', config.notionApiKey);
    }

    if (config.notionDatabaseId) {
      this.setConfig('notionDatabaseId', config.notionDatabaseId);
    }

    if (config.cacheDurationHours !== undefined) {
      this.setConfig('cacheDurationHours', config.cacheDurationHours.toString());
    }
  }

  /**
   * Retrieves cache statistics including total entries, expired entries, and total size.
   *
   * @returns Object with cache statistics
   */
  getCacheStats(): { totalEntries: number; expiredEntries: number; totalSize: number } {
    const totalStmt = this.db.prepare('SELECT COUNT(*) as count FROM cache');
    const totalResult = totalStmt.get() as { count: number };

    const expiredStmt = this.db.prepare(
      'SELECT COUNT(*) as count FROM cache WHERE expires_at <= ?',
    );
    const expiredResult = expiredStmt.get(Date.now()) as { count: number };

    const sizeStmt = this.db.prepare('SELECT SUM(LENGTH(processed_content)) as size FROM cache');
    const sizeResult = sizeStmt.get() as { size: number | null };

    return {
      totalEntries: totalResult.count,
      expiredEntries: expiredResult.count,
      totalSize: sizeResult.size || 0,
    };
  }

  /**
   * Generates a SHA-256 hash of content for change detection.
   *
   * @param content - Content to hash
   * @returns Hexadecimal hash string
   */
  generateContentHash(content: string): string {
    const crypto = require('crypto');
    return crypto.createHash('sha256').update(content).digest('hex');
  }

  /**
   * Closes the database connection.
   * Should be called before application shutdown.
   */
  close(): void {
    this.db.close();
  }

  /**
   * Creates a backup of the database at the specified path.
   *
   * @param backupPath - Destination path for backup file
   */
  backup(backupPath: string): void {
    // Use a filesystem copy for an immediate, synchronous backup so tests
    // that call backup() without awaiting will find the file.
    // Note: This is a pragmatic approach for local/testing use.
    try {
      // Ensure parent directory exists
      const dir = require('path').dirname(backupPath);
      if (!require('fs').existsSync(dir)) {
        require('fs').mkdirSync(dir, { recursive: true });
      }

      // Flush any pending transactions by running a checkpoint (best-effort)
      try {
        this.db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
      } catch (e) {
        // ignore
      }

      // Copy the SQLite file synchronously
      require('fs').copyFileSync(this.dbPath, backupPath);
    } catch (err) {
      // Fallback to using the built-in backup if available
      try {
        // Note: better-sqlite3's backup is asynchronous; we call it but do not await.
        // Keep this as a fallback for environments where fs.copyFileSync may not work.
        // @ts-ignore
        if (this.db && typeof (this.db as any).backup === 'function') {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (this.db as any).backup(backupPath);
        }
      } catch (e) {
        // final fallback: rethrow original error
        throw err;
      }
    }
  }

  /**
   * Runs VACUUM on the database to reclaim unused space and optimize performance.
   */
  vacuum(): void {
    this.db.exec('VACUUM');
  }
}
