import {
  isValidUrl,
  isYouTubeUrl,
  isPdfFile,
  sanitizeText,
  estimateReadingTime,
  extractTags,
  truncateText,
} from '../../src/utils/helpers';

describe('Helper Functions', () => {
  describe('isValidUrl', () => {
    test('should return true for valid HTTP URL', () => {
      expect(isValidUrl('http://example.com')).toBe(true);
    });

    test('should return true for valid HTTPS URL', () => {
      expect(isValidUrl('https://example.com')).toBe(true);
    });

    test('should return false for invalid URL', () => {
      expect(isValidUrl('not-a-url')).toBe(false);
    });

    test('should return false for empty string', () => {
      expect(isValidUrl('')).toBe(false);
    });
  });

  describe('isYouTubeUrl', () => {
    test('should return true for youtube.com URL', () => {
      expect(isYouTubeUrl('https://youtube.com/watch?v=test123')).toBe(true);
    });

    test('should return true for youtu.be URL', () => {
      expect(isYouTubeUrl('https://youtu.be/test123')).toBe(true);
    });

    test('should return false for non-YouTube URL', () => {
      expect(isYouTubeUrl('https://example.com')).toBe(false);
    });
  });

  describe('isPdfFile', () => {
    test('should return true for .pdf extension', () => {
      expect(isPdfFile('/path/to/document.pdf')).toBe(true);
    });

    test('should return true for .PDF extension', () => {
      expect(isPdfFile('/path/to/DOCUMENT.PDF')).toBe(true);
    });

    test('should return false for non-PDF file', () => {
      expect(isPdfFile('/path/to/document.txt')).toBe(false);
    });
  });

  describe('sanitizeText', () => {
    test('should remove extra whitespace', () => {
      expect(sanitizeText('hello    world')).toBe('hello world');
    });

    test('should remove newlines', () => {
      expect(sanitizeText('hello\nworld')).toBe('hello world');
    });

    test('should trim whitespace', () => {
      expect(sanitizeText('  hello world  ')).toBe('hello world');
    });

    test('should handle empty string', () => {
      expect(sanitizeText('')).toBe('');
    });
  });

  describe('estimateReadingTime', () => {
    test('should estimate reading time correctly', () => {
      const text = 'word '.repeat(200); // 200 words
      const time = estimateReadingTime(text);
      expect(time).toBeGreaterThan(0);
      expect(time).toBeLessThan(5); // ~1 minute for 200 words at 200 wpm
    });

    test('should return 0 for empty text', () => {
      expect(estimateReadingTime('')).toBe(0);
    });

    test('should handle single word', () => {
      expect(estimateReadingTime('word')).toBeGreaterThan(0);
    });
  });

  describe('extractTags', () => {
    test('should extract tags from content', () => {
      const content = 'This is about JavaScript and TypeScript programming';
      const title = 'JavaScript Guide';
      const tags = extractTags(content, title);

      expect(tags).toBeDefined();
      expect(Array.isArray(tags)).toBe(true);
      expect(tags.length).toBeGreaterThan(0);
    });

    test('should handle empty content', () => {
      const tags = extractTags('', '');
      expect(Array.isArray(tags)).toBe(true);
    });

    test('should extract from title', () => {
      const tags = extractTags('content', 'JavaScript Programming');
      expect(tags.some(tag => tag.toLowerCase().includes('javascript'))).toBe(true);
    });
  });

  describe('truncateText', () => {
    test('should truncate long text', () => {
      const text = 'a'.repeat(100);
      const truncated = truncateText(text, 50);
      expect(truncated.length).toBeLessThanOrEqual(50);
      expect(truncated).toContain('...');
    });

    test('should not truncate short text', () => {
      const text = 'short text';
      const truncated = truncateText(text, 50);
      expect(truncated).toBe(text);
    });

    test('should handle exact length', () => {
      const text = 'a'.repeat(50);
      const truncated = truncateText(text, 50);
      expect(truncated).toBe(text);
    });
  });
});
