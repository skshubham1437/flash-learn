export const isValidUrl = (string: string): boolean => {
  try {
    new URL(string);
    return true;
  } catch {
    return false;
  }
};

export const isYouTubeUrl = (url: string): boolean => {
  return /^https?:\/\/(www\.)?(youtube\.com|youtu\.be)/.test(url);
};

export const isPdfFile = (input: string): boolean => {
  return input.toLowerCase().endsWith('.pdf') || input.includes('application/pdf');
};

export const extractYouTubeVideoId = (url: string): string | null => {
  const regExp = /^.*((youtu.be\/)|(v\/)|(\/u\/\w\/)|(embed\/)|(watch\?))\??v?=?([^#&?]*).*/;
  const match = url.match(regExp);
  return match && match[7].length === 11 ? match[7] : null;
};

export const sanitizeText = (text: string): string => {
  return text
    .replace(/\s+/g, ' ')
    .replace(/\n\s*\n/g, '\n')
    .trim();
};

export const truncateText = (text: string, maxLength: number): string => {
  if (text.length <= maxLength) return text;
  return text.substring(0, maxLength - 3) + '...';
};

export const estimateReadingTime = (text: string): number => {
  const wordsPerMinute = 200;
  if (!text || text.trim().length === 0) return 0;
  const wordCount = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.ceil(wordCount / wordsPerMinute);
};

export const extractTags = (content: string, title: string): string[] => {
  const tags: string[] = [];
  const text = `${title} ${content}`.toLowerCase();

  const techKeywords = [
    'javascript',
    'typescript',
    'react',
    'node',
    'python',
    'ai',
    'ml',
    'api',
    'database',
    'cloud',
  ];
  const topicKeywords = [
    'tutorial',
    'guide',
    'review',
    'analysis',
    'introduction',
    'advanced',
    'beginner',
  ];

  techKeywords.forEach(keyword => {
    if (text.includes(keyword)) {
      tags.push(keyword);
    }
  });

  topicKeywords.forEach(keyword => {
    if (text.includes(keyword)) {
      tags.push(keyword);
    }
  });

  return [...new Set(tags)];
};
