import * as fs from 'fs';
import * as path from 'path';
import { runBatch } from '../../src/cli/batch';
import { LearningAgent } from '../../src/LearningAgent';

// Mock LearningAgent to avoid heavy processing
class MockAgent {
  async processInput(input: string): Promise<any> {
    if (input.includes('fail')) return { success: false };
    return {
      success: true,
      notes: { metadata: { title: 'T' }, summary: 's', structuredNotes: [], keyConcepts: [], actionableTakeaways: [], usefulQuotes: [] },
      flashcards: [],
    };
  }
  generateNotionBlock() { return '# test'; }
  exportFlashcards() { return { csvRows: ['a'], ankiTsvRows: ['b'] }; }
}

describe('runBatch', () => {
  const tmpFile = path.join(__dirname, 'batch-input.txt');
  const outDir = path.join(__dirname, 'batch-output');

  beforeAll(() => {
    fs.writeFileSync(tmpFile, 'https://example.com\nhttps://fail.example.com\n');
    if (!fs.existsSync(outDir)) fs.mkdirSync(outDir);
  });

  afterAll(() => {
    if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    if (fs.existsSync(outDir)) fs.rmSync(outDir, { recursive: true, force: true });
  });

  test('processes lines with mock agent', async () => {
    const agent = new MockAgent() as any;
    const result = await runBatch(tmpFile, { concurrency: 2, output: outDir }, agent as any);
    expect(result.successes).toBe(1);
    expect(result.failures).toBe(1);
  });
});

