import { UrlProcessor } from '../../src/processors/UrlProcessor';

describe('UrlProcessor', () => {
  const processor = new UrlProcessor();

  test('canProcess returns false for invalid URL', () => {
    expect(processor.canProcess('not-a-url')).toBe(false);
  });

  test('canProcess returns false for YouTube URLs', () => {
    expect(processor.canProcess('https://youtube.com/watch?v=123')).toBe(false);
  });

  // Note: network-based processing (fetching) is intentionally not tested here.
});

