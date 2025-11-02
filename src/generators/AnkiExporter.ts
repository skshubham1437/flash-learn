import Database from 'better-sqlite3';
import archiver from 'archiver';
import { createWriteStream, promises as fs } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { Flashcard } from '../types';
import logger from '../utils/logger';

/**
 * AnkiExporter creates .apkg files from flashcards.
 *
 * The .apkg format is a ZIP archive containing:
 * - collection.anki2: SQLite database with notes, cards, and metadata
 * - media: JSON file mapping media references (empty if no media)
 */
export class AnkiExporter {
  /**
   * Generate a .apkg file from flashcards
   * @param flashcards Array of flashcards to export
   * @param outputPath Path where the .apkg file should be saved
   * @param deckName Name of the Anki deck (default: "Flash-Learn")
   */
  async generateApkg(
    flashcards: Flashcard[],
    outputPath: string,
    deckName: string = 'Flash-Learn'
  ): Promise<void> {
    const tempDir = await fs.mkdtemp(join(tmpdir(), 'anki-'));
    const dbPath = join(tempDir, 'collection.anki2');
    const mediaPath = join(tempDir, 'media');

    try {
      // Create the SQLite database
      const db = new Database(dbPath);
      this.createAnkiDatabase(db, flashcards, deckName);
      db.close();

      // Create empty media file
      await fs.writeFile(mediaPath, '{}');

      // Create the .apkg ZIP archive
      await this.createZipArchive(outputPath, dbPath, mediaPath);

      logger.info({ outputPath, cardCount: flashcards.length }, 'Created .apkg file');
    } finally {
      // Cleanup temp files
      try {
        await fs.unlink(dbPath);
        await fs.unlink(mediaPath);
        await fs.rmdir(tempDir);
      } catch (err) {
        logger.warn({ err, tempDir }, 'Failed to cleanup temp files');
      }
    }
  }

  /**
   * Create the Anki SQLite database structure and populate it with flashcards
   */
  private createAnkiDatabase(db: Database.Database, flashcards: Flashcard[], deckName: string): void {
    const now = Date.now();
    const deckId = this.generateId();
    const modelId = this.generateId();

    // Create tables
    db.exec(`
      CREATE TABLE col (
        id              integer primary key,
        crt             integer not null,
        mod             integer not null,
        scm             integer not null,
        ver             integer not null,
        dty             integer not null,
        usn             integer not null,
        ls              integer not null,
        conf            text not null,
        models          text not null,
        decks           text not null,
        dconf           text not null,
        tags            text not null
      );

      CREATE TABLE notes (
        id              integer primary key,
        guid            text not null,
        mid             integer not null,
        mod             integer not null,
        usn             integer not null,
        tags            text not null,
        flds            text not null,
        sfld            integer not null,
        csum            integer not null,
        flags           integer not null,
        data            text not null
      );

      CREATE TABLE cards (
        id              integer primary key,
        nid             integer not null,
        did             integer not null,
        ord             integer not null,
        mod             integer not null,
        usn             integer not null,
        type            integer not null,
        queue           integer not null,
        due             integer not null,
        ivl             integer not null,
        factor          integer not null,
        reps            integer not null,
        lapses          integer not null,
        left            integer not null,
        odue            integer not null,
        odid            integer not null,
        flags           integer not null,
        data            text not null
      );

      CREATE TABLE revlog (
        id              integer primary key,
        cid             integer not null,
        usn             integer not null,
        ease            integer not null,
        ivl             integer not null,
        lastIvl         integer not null,
        factor          integer not null,
        time            integer not null,
        type            integer not null
      );

      CREATE TABLE graves (
        usn             integer not null,
        oid             integer not null,
        type            integer not null
      );

      CREATE INDEX ix_notes_usn on notes (usn);
      CREATE INDEX ix_cards_usn on cards (usn);
      CREATE INDEX ix_revlog_usn on revlog (usn);
      CREATE INDEX ix_cards_nid on cards (nid);
      CREATE INDEX ix_cards_sched on cards (did, queue, due);
      CREATE INDEX ix_revlog_cid on revlog (cid);
      CREATE INDEX ix_notes_csum on notes (csum);
    `);

    // Define the note model (card template)
    const model = {
      [modelId]: {
        id: modelId,
        name: 'Basic',
        type: 0,
        mod: Math.floor(now / 1000),
        usn: -1,
        sortf: 0,
        did: deckId,
        tmpls: [
          {
            name: 'Card 1',
            ord: 0,
            qfmt: '{{Front}}',
            afmt: '{{FrontSide}}\n\n<hr id=answer>\n\n{{Back}}',
            bqfmt: '',
            bafmt: '',
            did: null,
          },
        ],
        flds: [
          {
            name: 'Front',
            ord: 0,
            sticky: false,
            rtl: false,
            font: 'Arial',
            size: 20,
          },
          {
            name: 'Back',
            ord: 1,
            sticky: false,
            rtl: false,
            font: 'Arial',
            size: 20,
          },
        ],
        css: '.card {\n font-family: arial;\n font-size: 20px;\n text-align: center;\n color: black;\n background-color: white;\n}\n',
        latexPre:
          '\\documentclass[12pt]{article}\n\\special{papersize=3in,5in}\n\\usepackage[utf8]{inputenc}\n\\usepackage{amssymb,amsmath}\n\\pagestyle{empty}\n\\setlength{\\parindent}{0in}\n\\begin{document}\n',
        latexPost: '\\end{document}',
        latexsvg: false,
        req: [[0, 'all', [0, 1]]],
      },
    };

    // Define the deck
    const deck = {
      [deckId]: {
        id: deckId,
        name: deckName,
        mod: Math.floor(now / 1000),
        usn: -1,
        lrnToday: [0, 0],
        revToday: [0, 0],
        newToday: [0, 0],
        timeToday: [0, 0],
        collapsed: false,
        browserCollapsed: false,
        desc: '',
        dyn: 0,
        conf: 1,
        extendNew: 0,
        extendRev: 0,
      },
    };

    // Deck configuration
    const dconf = {
      '1': {
        id: 1,
        name: 'Default',
        mod: 0,
        usn: 0,
        maxTaken: 60,
        autoplay: true,
        timer: 0,
        replayq: true,
        new: {
          bury: false,
          delays: [1, 10],
          initialFactor: 2500,
          ints: [1, 4, 0],
          order: 1,
          perDay: 20,
        },
        rev: {
          bury: false,
          ease4: 1.3,
          ivlFct: 1.0,
          maxIvl: 36500,
          perDay: 200,
          hardFactor: 1.2,
        },
        lapse: {
          delays: [10],
          leechAction: 1,
          leechFails: 8,
          minInt: 1,
          mult: 0.0,
        },
        dyn: false,
      },
    };

    // Collection configuration
    const conf = {
      nextPos: 1,
      estTimes: true,
      activeDecks: [1],
      sortType: 'noteFld',
      timeLim: 0,
      sortBackwards: false,
      addToCur: true,
      curDeck: 1,
      newBury: true,
      newSpread: 0,
      dueCounts: true,
      curModel: modelId,
      collapseTime: 1200,
    };

    // Insert collection metadata
    const insertCol = db.prepare(
      'INSERT INTO col (id, crt, mod, scm, ver, dty, usn, ls, conf, models, decks, dconf, tags) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );

    insertCol.run(
      1,
      Math.floor(now / 1000),
      Math.floor(now / 1000),
      Math.floor(now / 1000),
      11,
      0,
      0,
      0,
      JSON.stringify(conf),
      JSON.stringify(model),
      JSON.stringify(deck),
      JSON.stringify(dconf),
      '{}'
    );

    // Insert notes and cards
    const insertNote = db.prepare(
      'INSERT INTO notes (id, guid, mid, mod, usn, tags, flds, sfld, csum, flags, data) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );

    const insertCard = db.prepare(
      'INSERT INTO cards (id, nid, did, ord, mod, usn, type, queue, due, ivl, factor, reps, lapses, left, odue, odid, flags, data) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );

    flashcards.forEach((flashcard, index) => {
      const noteId = this.generateId();
      const cardId = this.generateId();
      const guid = this.generateGuid();

      // Combine front and back with HTML formatting
      const front = this.escapeHtml(flashcard.front);
      const back = this.escapeHtml(flashcard.back);
      const fields = `${front}\x1f${back}`;

      // Calculate checksum for the first field
      const checksum = this.fieldChecksum(front);

      // Insert note
      insertNote.run(
        noteId,
        guid,
        modelId,
        Math.floor(now / 1000),
        -1,
        '',
        fields,
        0,
        checksum,
        0,
        ''
      );

      // Insert card
      insertCard.run(
        cardId,
        noteId,
        deckId,
        0,
        Math.floor(now / 1000),
        -1,
        0, // type: new
        0, // queue: new
        index + 1, // due: position in new queue
        0,
        0,
        0,
        0,
        0,
        0,
        0,
        0,
        ''
      );
    });
  }

  /**
   * Create a ZIP archive containing the database and media file
   */
  private async createZipArchive(
    outputPath: string,
    dbPath: string,
    mediaPath: string
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      const output = createWriteStream(outputPath);
      const archive = archiver('zip', { zlib: { level: 9 } });

      output.on('close', () => resolve());
      archive.on('error', (err) => reject(err));

      archive.pipe(output);
      archive.file(dbPath, { name: 'collection.anki2' });
      archive.file(mediaPath, { name: 'media' });
      archive.finalize();
    });
  }

  /**
   * Generate a random 13-digit ID (timestamp-based)
   */
  private generateId(): number {
    return Date.now() * 1000 + Math.floor(Math.random() * 1000);
  }

  /**
   * Generate a GUID for a note
   */
  private generateGuid(): string {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let result = '';
    for (let i = 0; i < 10; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
  }

  /**
   * Calculate checksum for field (used by Anki for duplicate detection)
   */
  private fieldChecksum(text: string): number {
    // Simple checksum implementation
    let sum = 0;
    for (let i = 0; i < text.length; i++) {
      sum = (sum * 31 + text.charCodeAt(i)) & 0x7fffffff;
    }
    return sum;
  }

  /**
   * Escape HTML special characters
   */
  private escapeHtml(text: string): string {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
      .replace(/\n/g, '<br>');
  }
}
