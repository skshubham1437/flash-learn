export interface ContentMetadata {
  title: string;
  author?: string;
  source: string;
  url?: string;
  filename?: string;
  publishDate?: Date;
  estimatedReadingTime?: number;
  estimatedDuration?: number;
  tags: string[];
  sourceType: 'url' | 'pdf' | 'youtube';
}

export interface ProcessedContent {
  metadata: ContentMetadata;
  mainThesis: string;
  sections: ContentSection[];
  keyPoints: string[];
  supportingEvidence: string[];
  usefulQuotes: string[];
  rawContent: string;
}

export interface ContentSection {
  heading: string;
  level: number;
  content: string[];
  subsections?: ContentSection[];
}

export interface StructuredNotes {
  metadata: ContentMetadata;
  summary: string;
  structuredNotes: ContentSection[];
  keyConcepts: KeyConcept[];
  actionableTakeaways: string[];
  usefulQuotes: string[];
}

export interface KeyConcept {
  term: string;
  definition: string;
}

export interface Flashcard {
  front: string;
  back: string;
  cardType: 'definition' | 'cloze' | 'concept' | 'step-by-step';
  studyTip?: string;
}

export interface FlashcardExport {
  csvRows: string[];
  ankiTsvRows: string[];
  apkgPath?: string; // Path to generated .apkg file
}

export interface NotionRecord {
  title: string;
  source: string;
  url?: string;
  filename?: string;
  date?: Date;
  tags: string[];
  summary: string;
}

export interface AppConfig {
  flashcardDensity: 'low' | 'medium' | 'high';
  noteLength: 'brief' | 'standard' | 'detailed';
  notionApiKey?: string;
  notionDatabaseId?: string;
  // LLM configuration
  enableLLM?: boolean;
  llmProvider?: 'openai' | 'gemini' | 'anthropic' | 'ollama';
  // OpenAI
  openaiApiKey?: string;
  openaiModel?: string;
  // Gemini
  geminiApiKey?: string;
  geminiModel?: string;
  // Anthropic
  anthropicApiKey?: string;
  anthropicModel?: string;
  // Ollama/local LLM configuration
  ollamaBaseUrl?: string;
  ollamaModel?: string;
  // Common LLM settings
  llmTemperature?: number;
  llmMaxTokens?: number;
  llmTimeoutMs?: number;
  llmStrict?: boolean; // If true, fail when LLM doesn't generate valid output
  cacheDurationHours: number;
}

export interface ProcessingResult {
  success: boolean;
  notes?: StructuredNotes;
  flashcards?: Flashcard[];
  notionRecord?: NotionRecord;
  error?: string;
}

export abstract class ContentProcessor {
  abstract canProcess(input: string): boolean;
  abstract process(input: string): Promise<ProcessedContent>;
}
