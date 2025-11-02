import dotenv from 'dotenv';
import { AppConfig } from '../types';

dotenv.config();

export const defaultConfig: AppConfig = {
  flashcardDensity: (process.env.FLASHCARD_DENSITY as 'low' | 'medium' | 'high') || 'medium',
  noteLength: (process.env.NOTE_LENGTH as 'brief' | 'standard' | 'detailed') || 'standard',
  notionApiKey: process.env.NOTION_API_KEY,
  notionDatabaseId: process.env.NOTION_DATABASE_ID,
  // LLM configuration
  enableLLM: process.env.ENABLE_LLM === '1' || process.env.ENABLE_LLM === 'true' || false,
  llmProvider:
    (process.env.LLM_PROVIDER as 'openai' | 'gemini' | 'anthropic' | 'ollama') || 'ollama',
  // OpenAI
  openaiApiKey: process.env.OPENAI_API_KEY,
  openaiModel: process.env.OPENAI_MODEL || 'gpt-3.5-turbo',
  // Gemini
  geminiApiKey: process.env.GEMINI_API_KEY,
  geminiModel: process.env.GEMINI_MODEL || 'gemini-pro',
  // Anthropic
  anthropicApiKey: process.env.ANTHROPIC_API_KEY,
  anthropicModel: process.env.ANTHROPIC_MODEL || 'claude-3-sonnet-20240229',
  // Ollama
  ollamaBaseUrl: process.env.OLLAMA_BASE_URL || 'http://localhost:11434',
  ollamaModel: process.env.OLLAMA_MODEL || 'llama2',
  // Common LLM settings
  llmTemperature: process.env.LLM_TEMPERATURE ? parseFloat(process.env.LLM_TEMPERATURE) : 0.2,
  llmMaxTokens: process.env.LLM_MAX_TOKENS ? parseInt(process.env.LLM_MAX_TOKENS, 10) : 512,
  llmTimeoutMs: process.env.LLM_TIMEOUT_MS ? parseInt(process.env.LLM_TIMEOUT_MS, 10) : 60000,
  llmStrict: process.env.LLM_STRICT === '1' || process.env.LLM_STRICT === 'true' || false,
  cacheDurationHours: parseInt(process.env.CACHE_DURATION_HOURS || '24', 10),
};

export const getFlashcardCount = (density: AppConfig['flashcardDensity']): number => {
  switch (density) {
    case 'low':
      return 5;
    case 'medium':
      return 10;
    case 'high':
      return 15;
    default:
      return 10;
  }
};

export const getNoteLengthLimits = (
  length: AppConfig['noteLength'],
): { summary: number; notes: number } => {
  switch (length) {
    case 'brief':
      return { summary: 150, notes: 5 };
    case 'standard':
      return { summary: 300, notes: 10 };
    case 'detailed':
      return { summary: 500, notes: 20 };
    default:
      return { summary: 300, notes: 10 };
  }
};
