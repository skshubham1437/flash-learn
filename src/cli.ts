#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import * as fs from 'fs';
import * as path from 'path';
import { LearningAgent } from './LearningAgent';
import { AppConfig } from './types';
import { runBatch } from './cli/batch';
import logger from './utils/logger';
import { processingHistogram, flashcardCounter } from './api/metrics';

const program = new Command();

const agent = new LearningAgent();

program
  .name('flash-learn')
  .description(
    'Personal Learning Agent - Convert links and documents into structured notes and Anki flashcards',
  )
  .version('1.0.0');

program
  .command('process <input>')
  .description('Process a URL or PDF file')
  .option('-o, --output <dir>', 'Output directory for generated files', './output')
  .option('--skip-notion', 'Skip Notion integration')
  .action(async (input: string, options) => {
    console.log(chalk.blue('🚀 Processing content...'));
    logger.info({ input }, 'CLI process invoked');

    const validation = agent.validateInput(input);
    if (!validation.valid) {
      console.error(chalk.red(`❌ ${validation.error}`));
      logger.warn({ validation }, 'Invalid input provided to CLI process');
      process.exit(1);
    }

    console.log(chalk.gray(`Input type: ${validation.type}`));
    logger.debug({ type: validation.type }, 'Input type detected');

    // Start metrics timer
    const timerEnd = processingHistogram.startTimer();
    const startTime = Date.now();

    try {
      const result = await agent.processInput(input, { skipNotion: options.skipNotion });

      if (!result.success) {
        console.error(chalk.red(`❌ Processing failed: ${result.error}`));
        timerEnd({ sourceType: validation.type || 'unknown', status: 'error' });
        process.exit(1);
      }

      const processingTime = ((Date.now() - startTime) / 1000).toFixed(2);
      console.log(chalk.green(`✅ Content processed successfully! (${processingTime}s)`));
      logger.info({ input, processingTime }, 'Content processed successfully via CLI');

      const outputDir = path.resolve(options.output);
      if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
      }

      if (result.notes) {
        const notesFile = path.join(outputDir, `notes-${Date.now()}.md`);
        const notionBlock = agent.generateNotionBlock(result.notes);
        fs.writeFileSync(notesFile, notionBlock);
        console.log(chalk.blue(`📝 Notes saved to: ${notesFile}`));
        logger.info({ notesFile }, 'Notes saved to disk');
      }

      if (result.flashcards) {
        const timestamp = Date.now();

        // Generate .apkg file (Anki package)
        const apkgFile = path.join(outputDir, `flashcards-${timestamp}.apkg`);
        const deckName = result.notes?.metadata.title || 'Flash-Learn';
        await agent.exportFlashcardsToApkg(result.flashcards, apkgFile, deckName);
        console.log(chalk.blue(`🎴 Anki flashcards (.apkg) saved to: ${apkgFile}`));
        logger.info({ apkgFile }, 'Anki .apkg file saved to disk');

        console.log(chalk.yellow('\n📊 Flashcard Summary:'));
        console.log(`Generated ${result.flashcards.length} flashcards`);

        // Update flashcard metrics
        flashcardCounter.inc(result.flashcards.length);

        const typeCount: Record<string, number> = {};
        result.flashcards.forEach(card => {
          typeCount[card.cardType] = (typeCount[card.cardType] || 0) + 1;
        });

        Object.entries(typeCount).forEach(([type, count]) => {
          console.log(`  ${type}: ${count} cards`);
        });

        const sample = agent.generateFlashcardSample(result.flashcards);
        console.log(chalk.gray('\n' + sample));
      }

      // If Notion was attempted/successful and not explicitly skipped, report it
      if (result.notionRecord && !options.skipNotion) {
        console.log(chalk.green('✅ Content saved to Notion'));
      }

      // End metrics timer with success status
      timerEnd({ sourceType: validation.type || 'unknown', status: 'success' });

      // Log metrics summary
      logger.info({
        sourceType: validation.type,
        flashcardCount: result.flashcards?.length || 0,
        processingTime,
        notionSaved: !!result.notionRecord && !options.skipNotion
      }, 'CLI metrics summary');
    } catch (error: any) {
      console.error(chalk.red(`❌ Error: ${error.message}`));
      logger.error({ err: error }, 'Unhandled error in CLI process command');
      timerEnd({ sourceType: validation.type || 'unknown', status: 'error' });
      process.exit(1);
    }
  });

program
  .command('config')
  .description('Manage configuration settings')
  .option('-s, --set <key=value>', 'Set a configuration value')
  .option('-g, --get <key>', 'Get a configuration value')
  .option('-l, --list', 'List all configuration values')
  .action(options => {
    if (options.set) {
      const [key, value] = options.set.split('=');
      if (!key || !value) {
        console.error(chalk.red('❌ Invalid format. Use: key=value'));
        process.exit(1);
      }

      const config: Partial<AppConfig> = {};

      switch (key) {
        case 'flashcardDensity':
          if (!['low', 'medium', 'high'].includes(value)) {
            console.error(chalk.red('❌ flashcardDensity must be: low, medium, or high'));
            process.exit(1);
          }
          config.flashcardDensity = value as 'low' | 'medium' | 'high';
          break;
        case 'noteLength':
          if (!['brief', 'standard', 'detailed'].includes(value)) {
            console.error(chalk.red('❌ noteLength must be: brief, standard, or detailed'));
            process.exit(1);
          }
          config.noteLength = value as 'brief' | 'standard' | 'detailed';
          break;
        case 'notionApiKey':
          config.notionApiKey = value;
          break;
        case 'notionDatabaseId':
          config.notionDatabaseId = value;
          break;
        case 'cacheDurationHours':
          const hours = parseInt(value, 10);
          if (isNaN(hours) || hours < 1) {
            console.error(chalk.red('❌ cacheDurationHours must be a positive number'));
            process.exit(1);
          }
          config.cacheDurationHours = hours;
          break;
        default:
          console.error(chalk.red(`❌ Unknown configuration key: ${key}`));
          process.exit(1);
      }

      agent.updateConfig(config);
      console.log(chalk.green(`✅ Configuration updated: ${key} = ${value}`));
    } else if (options.get) {
      const config = agent.getConfig();
      const value = (config as any)[options.get];
      if (value !== undefined) {
        console.log(chalk.blue(`${options.get}: ${value}`));
      } else {
        console.error(chalk.red(`❌ Unknown configuration key: ${options.get}`));
      }
    } else if (options.list) {
      const config = agent.getConfig();
      console.log(chalk.blue('Current Configuration:'));
      console.log(`  flashcardDensity: ${config.flashcardDensity}`);
      console.log(`  noteLength: ${config.noteLength}`);
      console.log(`  notionApiKey: ${config.notionApiKey ? '***configured***' : 'not set'}`);
      console.log(
        `  notionDatabaseId: ${config.notionDatabaseId ? '***configured***' : 'not set'}`,
      );
      console.log(`  cacheDurationHours: ${config.cacheDurationHours}`);
    } else {
      console.error(chalk.red('❌ Use --set, --get, or --list'));
      process.exit(1);
    }
  });

program
  .command('cache')
  .description('Manage content cache')
  .option('-c, --clear', 'Clear all cached content')
  .option('-e, --clear-expired', 'Clear only expired cached content')
  .option('-s, --stats', 'Show cache statistics')
  .action(options => {
    if (options.clear) {
      const cleared = agent.clearCache();
      console.log(chalk.green(`✅ Cleared ${cleared} cached entries`));
    } else if (options.clearExpired) {
      const cleared = agent.clearExpiredCache();
      console.log(chalk.green(`✅ Cleared ${cleared} expired cached entries`));
    } else if (options.stats) {
      const stats = agent.getCacheStats();
      console.log(chalk.blue('Cache Statistics:'));
      console.log(`  Total entries: ${stats.totalEntries}`);
      console.log(`  Expired entries: ${stats.expiredEntries}`);
      console.log(`  Total size: ${(stats.totalSize / 1024 / 1024).toFixed(2)} MB`);
    } else {
      console.error(chalk.red('❌ Use --clear, --clear-expired, or --stats'));
      process.exit(1);
    }
  });

program
  .command('test-notion')
  .description('Test Notion integration')
  .action(async () => {
    console.log(chalk.blue('🔍 Testing Notion connection...'));

    try {
      const connected = await agent.testNotionConnection();
      if (connected) {
        console.log(chalk.green('✅ Notion connection successful'));
      } else {
        console.log(chalk.red('❌ Notion connection failed'));
        console.log(
          chalk.yellow('💡 Make sure NOTION_API_KEY and NOTION_DATABASE_ID are configured'),
        );
      }
    } catch (error: any) {
      console.error(chalk.red(`❌ Error testing Notion: ${error.message}`));
    }
  });

program
  .command('setup')
  .description('Interactive setup wizard')
  .action(async () => {
    console.log(chalk.blue('🎯 Flash Learn Setup Wizard'));
    console.log();

    console.log(chalk.yellow('Configuration options:'));
    console.log('1. Flashcard density: low (5 cards), medium (10 cards), high (15+ cards)');
    console.log('2. Note length: brief, standard, detailed');
    console.log('3. Notion integration: API key and database ID');
    console.log();

    console.log(chalk.gray('Use the following commands to configure:'));
    console.log('  flash-learn config --set flashcardDensity=medium');
    console.log('  flash-learn config --set noteLength=standard');
    console.log('  flash-learn config --set notionApiKey=your_key_here');
    console.log('  flash-learn config --set notionDatabaseId=your_db_id_here');
    console.log();

    console.log(chalk.gray('Example usage:'));
    console.log('  flash-learn process https://example.com/article');
    console.log('  flash-learn process /path/to/document.pdf');
    console.log('  flash-learn process https://youtube.com/watch?v=example');
  });

program
  .command('backup <dest>')
  .description('Backup database to specified path')
  .action((backupPath: string) => {
    try {
      agent.backup(backupPath);
      console.log(chalk.green(`✅ Database backed up to: ${backupPath}`));
    } catch (error: any) {
      console.error(chalk.red(`❌ Backup failed: ${error.message}`));
    }
  });

program
  .command('batch <file>')
  .description('Process a list of inputs (one per line) concurrently')
  .option('-c, --concurrency <n>', 'Concurrency level', '3')
  .option('-o, --output <dir>', 'Output directory', './output')
  .option('--skip-notion', 'Skip Notion integration')
  .action(async (file: string, options) => {
    console.log(chalk.blue('🚀 Starting batch processing...'));
    try {
      const concurrency = parseInt(options.concurrency, 10) || 3;
      const result = await runBatch(file, { concurrency, output: options.output, skipNotion: options.skipNotion }, agent);
      console.log(chalk.green(`✅ Batch complete: ${result.successes} succeeded, ${result.failures} failed`));
    } catch (err: any) {
      console.error(chalk.red(`❌ Batch failed: ${err.message}`));
      process.exit(1);
    }
  });

process.on('SIGINT', async () => {
  console.log(chalk.yellow('\n🔄 Cleaning up...'));
  await agent.cleanup();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  await agent.cleanup();
  process.exit(0);
});

program.parse();
