# Quick Start — Flash-Learn REST API

This quick-start guide shows the HTTP endpoints provided by the Flash-Learn REST API and example requests you can use to process content programmatically.

Base URL (example):

- http://localhost:3000/api/v1

Authentication
- The API is protected by an API key. Provide it via the `Authorization` header as `Bearer <API_KEY>` or `X-API-KEY: <API_KEY>`.

Common headers
- Content-Type: application/json
- Accept: application/json

Health

GET /health
- Purpose: quick service health check
- Authentication: none
- Response (200):

```json
{
  "status": "healthy",
  "timestamp": "2025-11-01T12:00:00.000Z",
  "uptime": 12345.6,
  "responseTime": 12,
  "services": { "database": true, "llm": null, "notion": null }
}
```

Example (curl):

```bash
curl http://localhost:3000/api/v1/health
```

Process content

POST /process
- Purpose: Process a single input (URL, YouTube link, or PDF path accessible to server) and return notes + flashcards.
- Auth: required
- Content-Type: application/json
- Body parameters:
  - input (string) — URL or server-accessible path to a PDF
  - skipNotion (boolean, optional) — whether to skip Notion integration
  - config (object, optional) — overrides (flashcardDensity, noteLength)

Request example:

```bash
curl -X POST "http://localhost:3000/api/v1/process" \
  -H "Authorization: Bearer $API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "input": "https://example.com/article",
    "skipNotion": true,
    "config": { "flashcardDensity": "medium", "noteLength": "standard" }
  }'
```

Successful response (200):

```json
{
  "success": true,
  "notes": {
    "metadata": { "title": "Example Article", "source": "example.com", "tags": ["tutorial"] },
    "summary": "Concise summary...",
    "structuredNotes": [ /* sections */ ],
    "keyConcepts": [{ "term": "X", "definition": "..." }],
    "actionableTakeaways": ["..."],
    "usefulQuotes": ["..."]
  },
  "flashcards": [
    { "front": "What is X?", "back": "X is...", "cardType": "definition" }
  ],
  "notionRecord": { "title": "Example Article", "summary": "..." }
}
```

Error responses
- 400 Bad Request — invalid input or missing parameters
- 401 Unauthorized — missing/invalid API key
- 422 Unprocessable Entity — processor failed to parse content
- 500 Internal Server Error — unexpected error

Fetch (Node) example

```js
import fetch from 'node-fetch';

const res = await fetch('http://localhost:3000/api/v1/process', {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${process.env.API_KEY}`,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({ input: 'https://example.com/article' })
});
const data = await res.json();
console.log(data);
```

Get processing status / job (if server is implemented as async job queue)

GET /process/:jobId
- Purpose: retrieve status/result of an asynchronous processing job
- Response example:

```json
{
  "jobId": "abc123",
  "status": "completed",
  "result": { /* same shape as POST /process response */ }
}
```

Configuration management

GET /config
- Returns current application configuration (non-sensitive fields). Requires auth.

PUT /config
- Body: JSON object with configuration keys to update (flashcardDensity, noteLength, cacheDurationHours, enableLLM, etc.)
- Returns: { success: true }

Cache management

GET /cache/stats
- Returns: { totalEntries, expiredEntries, totalSize }

DELETE /cache
- Clears all cached entries (admin operation). Returns { success: true, cleared: N }

DELETE /cache/expired
- Clears only expired cache entries. Returns { success: true, cleared: N }

Sample curl: clear expired cache

```bash
curl -X DELETE "http://localhost:3000/api/v1/cache/expired" -H "Authorization: Bearer $API_KEY"
```

Best practices & tips

- When processing many inputs, prefer using the CLI `flash-learn batch urls.txt --concurrency=5` (avoids large numbers of concurrent requests to the API).
- For production, run the API behind TLS and an API gateway. Keep API keys secret.
- If using LLMs (enableLLM=true), set appropriate timeouts and monitor model latency.
- Large PDFs should be uploaded to a location accessible by the server (S3 or mounted disk) and then referenced by path or URL.

Troubleshooting

- 401 errors: verify your API key and header format.
- Slow requests: check LLM provider latency and database performance.
- Paywalled pages: try fetching via different user agent or provide a PDF copy of the article.

Where to go next
- Full API reference: `docs/API_IMPLEMENTATION_GUIDE.md`
- Architecture & sequence diagrams: `docs/ARCHITECTURE.md`
- CLI quickstart: `docs/README.md` (Quick Start section)

---

This quick start focuses on the commonly used endpoints; consult the `src/api/` code and `docs/API_IMPLEMENTATION_GUIDE.md` for full route and schema definitions.
