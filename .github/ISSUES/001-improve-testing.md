Title: Improve testing for processors and LLM clients

Body:
- Add unit tests for `PdfProcessor`, `UrlProcessor`, `YouTubeProcessor` that include fixtures and mocks.
- Add mocked LLM client tests for `LLMFactory` and `FlashcardGenerator.generateFlashcardsAsync`.
- Add CI job to run `npm test -- --coverage` and fail if coverage < threshold.

Acceptance criteria:
- New tests added under `tests/unit` and `tests/integration`.
- CI workflow updated to run tests and coverage.

