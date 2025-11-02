# Flash-Learn — Architecture & Application Flow

This document describes the high-level architecture, components, data shapes, and the runtime flow of the Flash-Learn application.

## Goals
- Convert URLs, YouTube videos, and PDFs into concise notes and Anki-compatible flashcards.
- Store notes in Notion and export flashcards as CSV/Anki TSV.
- Prefer LLM (Ollama) for flashcard generation with a configurable strict mode.
- Cache processed content locally and support configuration via env and DB.

## High-level components

- CLI: `src/cli.ts` — user entrypoint. Parses flags and calls `LearningAgent`.
- LearningAgent: `src/LearningAgent.ts` — orchestrator. Validates input, selects processor, orchestrates generators, Notion integration, caching, and exports.
- Processors: `src/processors/` — implement `ContentProcessor`:
  - `UrlProcessor` — fetches and sanitizes HTML pages (Puppeteer + Axios + Cheerio).
  - `YouTubeProcessor` — fetches transcripts and metadata.
  - `PdfProcessor` — reads PDFs via `pdf-parse`.
- Generators: `src/generators/`:
  - `NotesGenerator` — builds summary, structured notes, key concepts, and actionable takeaways.
  - `FlashcardGenerator` — creates heuristic flashcards and optionally calls the `OllamaClient` to refine/generate flashcards.
- LLM/LLM client: `src/llm/OllamaClient.ts` — thin wrapper over local Ollama instance.
- Integrations:
  - `src/integrations/NotionIntegrator.ts` — pushes notes into a Notion database (if configured).
- Database: `src/database/index.ts` — `better-sqlite3` to cache processed content and persist app config.
- Utilities: `src/utils/` — helpers and error classes.

## Data shapes
- ProcessedContent:
  - metadata: { title, author, source, url?, filename?, publishDate?, estimatedReadingTime?, tags[], sourceType }
  - mainThesis: string
  - sections: [{ heading, level, content[] }]
  - keyPoints: string[]
  - supportingEvidence: string[]
  - usefulQuotes: string[]
  - rawContent: string

- StructuredNotes:
  - metadata + summary + structuredNotes + keyConcepts + actionableTakeaways + usefulQuotes

- Flashcard:
  - front, back, cardType, studyTip?

## Runtime flow (sequence)
1. CLI parses args and constructs a `LearningAgent` with config (from env, DB default).
2. Input validation in `LearningAgent.validateInput`:
   - URL -> `UrlProcessor` or `YouTubeProcessor` (if YouTube URL)
   - PDF path -> `PdfProcessor`
3. Cache check: DB lookup via `DatabaseManager.getCachedContent(input)`; if cached and valid, use it.
4. Processor execution: `processor.process(input)` returns `ProcessedContent`.
5. Notes generation: `NotesGenerator.generateNotes(processedContent)`.
6. Flashcard generation:
   - If `enableLLM` is true: call `FlashcardGenerator.generateFlashcardsAsync(...)`.
     - This calls `OllamaClient.generate(prompt)` and expects JSON array response. If `ollamaStrict` is true, failures throw; otherwise fall back to heuristics.
   - Else: `FlashcardGenerator.generateFlashcards(...)` (heuristics only).
7. Notion integration (optional): `NotionIntegrator.createNotionRecord(notes)` — if configured and not skipped.
8. Export flashcards to CSV & Anki TSV on disk and save notes to markdown.
9. Cache the processed content and return result.

## Error handling
- Each component throws typed errors (see `src/utils/errors.ts`).
- LearningAgent catches processing errors and returns `ProcessingResult.success=false` with an error message.
- Notion/Llm failures are logged; behavior changes depending on `ollamaStrict`.

## Extensibility points
- Add new `ContentProcessor` by extending the abstract class and registering it in `LearningAgent.processors`.
- Replace or add LLM backends by implementing the same `OllamaClient` interface.
- Add a web server/REST API wrapper that calls `LearningAgent.processInput`.

## Observability & metrics (recommended)
- Add structured logging (pino/winston) and request IDs.
- Emit metrics for processed inputs, cache hit/miss, LLM success, Notion writes.

## Scaling considerations
- Puppeteer is heavy: for production, consider a dedicated scraping microservice or headless browser pool.
- Use a real DB (Postgres) if concurrency or scale increases; use Redis for caching if cross-process caching required.

## Security & privacy notes
- Do not log secrets. Use env vars or secret management for keys.
- Notion notes: The integrator stores only notes and metadata; confirm compliance if using private/proprietary content.

## Recommended next improvements
- Add unit tests (Jest) and integration tests that run against a local Ollama instance.
- Add CI pipeline (build, lint, test) and a release workflow.
- Add a web API and minimal UI for convenience.

---

This architecture file should help contributors understand the code flow and where to extend or harden the system.
