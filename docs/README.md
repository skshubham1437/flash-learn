# Flash Learn 🧠

A Personal Learning Agent that converts links and documents into structured notes and Anki-compatible flashcards, with seamless Notion integration.

## Features

- **Multi-Format Support**: Process blog posts, YouTube videos, and PDF documents
- **Smart Content Extraction**: Automatically identify titles, authors, key points, and supporting evidence
- **Structured Note Generation**: Create organized notes with metadata, summaries, and key concepts
- **Anki Flashcard Export**: Generate multiple card types (definition, cloze, concept, step-by-step)
- **Notion Integration**: Automatically save notes to your Notion workspace
- **Configurable Settings**: Customize flashcard density and note length
- **Local Caching**: Improve performance with intelligent content caching
- **CLI Interface**: Simple command-line tools for all operations

## Quick Start

### Installation

```bash
npm install
npm run build
```

### Configuration

Set up your environment variables:

```bash
cp .env.example .env
# Edit .env with your Notion credentials
```

Run the setup wizard:

```bash
npm run cli setup
```

### Basic Usage

Process a blog post:
```bash
npm run cli process "https://example.com/article"
```

Process a YouTube video:
```bash
npm run cli process "https://youtube.com/watch?v=example"
```

Process a PDF document:
```bash
npm run cli process "/path/to/document.pdf"
```

## Configuration Options

Configure your settings using the CLI:

```bash
# Set flashcard density (low=5, medium=10, high=15+ cards)
npm run cli config --set flashcardDensity=medium

# Set note length (brief, standard, detailed)
npm run cli config --set noteLength=standard

# Configure Notion integration
npm run cli config --set notionApiKey=your_key_here
npm run cli config --set notionDatabaseId=your_database_id

# Set cache duration in hours
npm run cli config --set cacheDurationHours=24
```

View current settings:
```bash
npm run cli config --list
```

## Commands

### Process Content
```bash
npm run cli process <input> [options]
  -o, --output <path>  Output directory (default: ./output)
  --no-notion         Skip Notion integration
```

### Manage Configuration
```bash
npm run cli config [options]
  -s, --set <key=value>  Set configuration
  -g, --get <key>        Get configuration value
  -l, --list            List all settings
```

### Cache Management
```bash
npm run cli cache [options]
  -c, --clear           Clear all cache
  -e, --clear-expired   Clear expired cache only
  -s, --stats          Show cache statistics
```

### Notion Integration
```bash
npm run cli test-notion    # Test Notion connection
```

### Database Operations
```bash
npm run cli backup <path>  # Backup database
```

## Output Formats

### Structured Notes
Notes are generated with:
- **Metadata**: Source type, title, author, URL, date, tags
- **Summary**: Concise overview (150-500 words based on settings)
- **Structured Notes**: Organized by headings and bullet points
- **Key Concepts**: Term definitions extracted from content
- **Actionable Takeaways**: Practical next steps
- **Useful Quotes**: Notable quotes and formulas

### Flashcards

Generated in multiple formats:
- **CSV**: Excel-compatible with headers
- **Anki TSV**: Tab-separated for direct import

Card types include:
- **Definition**: "What is X?" → "X is..."
- **Concept**: Main idea explanations
- **Cloze**: Fill-in-the-blank questions
- **Step-by-step**: Process and procedure cards

### Notion Integration

Automatically creates structured pages in your Notion database with:
- Rich text formatting
- Proper heading hierarchy
- Bulleted and numbered lists
- Quote blocks
- Metadata properties

## Error Handling

The system handles:
- **Paywall Detection**: Identifies subscription-required content
- **Network Issues**: Graceful retry with fallback methods
- **Invalid Inputs**: Clear validation and error messages
- **Notion API Errors**: Helpful troubleshooting suggestions

## Caching

- Local SQLite database for processed content
- Configurable cache duration (default: 24 hours)
- Automatic cleanup of expired entries
- Content hashing to detect changes

## Development

### Project Structure
```
src/
├── processors/         # Content extraction (URL, YouTube, PDF)
├── generators/         # Note and flashcard generation
├── integrations/       # Notion API integration
├── database/           # SQLite caching and config
├── types/              # TypeScript definitions
├── utils/              # Helper functions and errors
├── config/             # Configuration management
├── LearningAgent.ts    # Main orchestrator class
├── cli.ts              # Command-line interface
└── index.ts            # Public API exports
```

### Build and Test
```bash
npm run build      # Compile TypeScript
npm run dev        # Development mode
npm start          # Run compiled version
npm run cli        # Run CLI commands
```

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## License

ISC License - see LICENSE file for details.

## Troubleshooting

If you run into problems, open an issue with reproduction steps and include logs from the CLI. For secrets or security issues, contact repository owners privately.

  processingHistogram = new client.Histogram({
    name: 'flashlearn_processing_seconds',
    help: 'Processing time per input in seconds',
    labelNames: ['sourceType', 'status'],
    buckets: [0.1, 0.5, 1, 2, 5, 10, 30],
  });
