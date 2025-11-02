Title: Implement Puppeteer Browser Pool and batch processing

Body:
- Implement a small `BrowserPool` (src/utils/BrowserPool.ts) to reuse Puppeteer browsers/pages.
- Add CLI flag for batch processing with concurrency
- Add tests and benchmark scripts to verify performance improvements.

Acceptance criteria:
- BrowserPool implemented and used by `UrlProcessor`.
- Batch CLI command added and documented.

