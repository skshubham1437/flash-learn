# Flash-Learn Setup & Getting Started Guide

Complete guide for setting up Flash-Learn after the latest improvements.

---

## 📦 Installation

### Prerequisites

- **Node.js**: v18.x or v20.x
- **npm**: v9+ (comes with Node.js)
- **Git**: For cloning the repository
- **Optional**: Ollama (for LLM features)
- **Optional**: Notion account (for Notion integration)

### Step 1: Clone & Install

```bash
# Clone the repository
git clone https://github.com/your-username/flash-learn.git
cd flash-learn

# Install dependencies
npm install

# This will install:
# - pino & pino-pretty (NEW: structured logging)
# - All existing dependencies
# - Development dependencies including Jest
```

### Step 2: Configure Environment

```bash
# Copy the example environment file
cp .env.example .env

# Edit .env with your configuration
nano .env  # or use your preferred editor
```

#### Minimal Configuration

```bash
# .env (minimal setup)
FLASHCARD_DENSITY=medium
NOTE_LENGTH=standard
CACHE_DURATION_HOURS=24

# LLM disabled for basic usage
ENABLE_LLM=false
```

#### Full Configuration (With All Features)

```bash
# .env (full setup)

# Application Settings
FLASHCARD_DENSITY=medium        # low | medium | high
NOTE_LENGTH=standard            # brief | standard | detailed
CACHE_DURATION_HOURS=24

# Notion Integration (Optional)
NOTION_API_KEY=secret_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
NOTION_DATABASE_ID=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx

# LLM/Ollama Configuration (Optional)
ENABLE_LLM=true
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=llama2            # or mistral, codellama, etc.
OLLAMA_TIMEOUT_MS=60000
OLLAMA_STRICT=false

# Logging (Optional)
LOG_LEVEL=info                 # fatal | error | warn | info | debug | trace
NODE_ENV=development           # development | production
```

### Step 3: Build the Project

```bash
# Compile TypeScript to JavaScript
npm run build

# This creates the dist/ directory with compiled code
```

### Step 4: Verify Installation

```bash
# Run tests to ensure everything works
npm test

# Run a simple validation
npm run cli -- --version

# Check configuration
npm run cli -- config --list
```

---

## 🚀 Quick Start

### Process Your First URL

```bash
# Process a web article
npm run cli -- process https://example.com/article

# Output will be saved to ./output/ by default
```

### Process a YouTube Video

```bash
npm run cli -- process https://youtube.com/watch?v=dQw4w9WgXcQ
```

### Process a PDF

```bash
npm run cli -- process /path/to/document.pdf
```

### Custom Output Directory

```bash
npm run cli -- process https://example.com/article -o ./my-notes
```

### Skip Notion Integration

```bash
npm run cli -- process https://example.com/article --skip-notion
```

---

## ⚙️ Configuration

### Using the CLI

```bash
# View current configuration
npm run cli -- config --list

# Set flashcard density
npm run cli -- config --set flashcardDensity=high

# Set note length
npm run cli -- config --set noteLength=detailed

# Set cache duration
npm run cli -- config --set cacheDurationHours=48

# Set Notion credentials
npm run cli -- config --set notionApiKey=secret_xxx
npm run cli -- config --set notionDatabaseId=xxx
```

### Configuration Options

| Setting | Values | Description |
|---------|--------|-------------|
| `flashcardDensity` | `low` (5), `medium` (10), `high` (15+) | Number of flashcards to generate |
| `noteLength` | `brief`, `standard`, `detailed` | Verbosity of generated notes |
| `cacheDurationHours` | Number (e.g., `24`, `48`, `72`) | How long to cache processed content |
| `notionApiKey` | String | Your Notion integration token |
| `notionDatabaseId` | String | Target Notion database ID |

---

## 🧪 Testing (NEW)

### Run All Tests

```bash
npm test
```

### Watch Mode (Development)

```bash
npm run test:watch
```

### Generate Coverage Report

```bash
npm run test:coverage

# View coverage report
open coverage/lcov-report/index.html
```

### Run Specific Test Suites

```bash

```
