// Mock pdf-parse to avoid ESM import issues in test environment
jest.mock('pdf-parse', () => {
  return jest.fn(async (_buffer: Buffer) => {
    return { text: 'Sample PDF content for test' };
  });
});

import * as path from 'path';
import { PdfProcessor } from '../../src';

describe('PdfProcessor', () => {
  const processor = new PdfProcessor();

  test('canProcess returns false for non-existent file', () => {
    const valid = processor.canProcess('/path/to/nonexistent.pdf');
    expect(valid).toBe(false);
  });

  test('process throws for non-existent file', async () => {
    await expect(processor.process('/path/to/nonexistent.pdf')).rejects.toBeTruthy();
  });

  test('process parses small PDF fixture', async () => {
    const fixture = path.join(__dirname, '../fixtures/sample.pdf');
    expect(processor.canProcess(fixture)).toBe(true);

    const result = await processor.process(fixture);
    expect(result).toBeDefined();
    expect(result.metadata).toBeDefined();
    expect(result.rawContent).toBeDefined();
    expect(result.rawContent).toContain('Sample PDF content');
  });

  // Note: a full successful process test would need a small sample PDF fixture.
});
