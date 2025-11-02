import { Client } from '@notionhq/client';
import { StructuredNotes, NotionRecord, AppConfig } from '../types';
import { NotionIntegrationError } from '../utils/errors';
import logger from '../utils/logger';

export class NotionIntegrator {
  private client?: Client;

  constructor(private config: AppConfig) {
    if (config.notionApiKey) {
      this.client = new Client({
        auth: config.notionApiKey,
      });
    }
  }

  isConfigured(): boolean {
    return !!(this.config.notionApiKey && this.config.notionDatabaseId);
  }

  async createNotionRecord(notes: StructuredNotes): Promise<string | null> {
    if (!this.isConfigured() || !this.client) {
      throw new NotionIntegrationError(
        'Notion integration not configured. Please set NOTION_API_KEY and NOTION_DATABASE_ID.',
      );
    }

    try {
      const notionRecord = this.convertToNotionRecord(notes);
      const response = await this.client.pages.create({
        parent: {
          database_id: this.config.notionDatabaseId!,
        },
        properties: this.buildNotionProperties(notionRecord),
        children: this.buildNotionBlocks(notes),
      });

      return response.id;
    } catch (error: any) {
      if (error.code === 'object_not_found') {
        throw new NotionIntegrationError(
          'Notion database not found. Please check your NOTION_DATABASE_ID.',
        );
      } else if (error.code === 'unauthorized') {
        throw new NotionIntegrationError(
          'Unauthorized access to Notion. Please check your NOTION_API_KEY and permissions.',
        );
      } else {
        throw new NotionIntegrationError(`Failed to create Notion record: ${error.message}`);
      }
    }
  }

  private convertToNotionRecord(notes: StructuredNotes): NotionRecord {
    const metadata = notes.metadata;
    return {
      title: metadata.title,
      source: metadata.author || metadata.source,
      url: metadata.url,
      filename: metadata.filename,
      date: metadata.publishDate,
      tags: metadata.tags,
      summary: notes.summary,
    };
  }

  private buildNotionProperties(record: NotionRecord): any {
    const properties: any = {
      Title: {
        title: [
          {
            text: {
              content: record.title,
            },
          },
        ],
      },
      Source: {
        rich_text: [
          {
            text: {
              content: record.source,
            },
          },
        ],
      },
      Summary: {
        rich_text: [
          {
            text: {
              content: record.summary.substring(0, 2000), // Notion has a limit
            },
          },
        ],
      },
      Tags: {
        multi_select: record.tags.map(tag => ({ name: tag })),
      },
    };

    if (record.url) {
      properties['URL'] = {
        url: record.url,
      };
    }

    if (record.filename) {
      properties['Filename'] = {
        rich_text: [
          {
            text: {
              content: record.filename,
            },
          },
        ],
      };
    }

    if (record.date) {
      properties['Date'] = {
        date: {
          start: record.date.toISOString().split('T')[0],
        },
      };
    }

    return properties;
  }

  private buildNotionBlocks(notes: StructuredNotes): any[] {
    const blocks: any[] = [];

    blocks.push({
      object: 'block',
      type: 'heading_2',
      heading_2: {
        rich_text: [
          {
            type: 'text',
            text: {
              content: 'Summary',
            },
          },
        ],
      },
    });

    blocks.push({
      object: 'block',
      type: 'paragraph',
      paragraph: {
        rich_text: [
          {
            type: 'text',
            text: {
              content: notes.summary,
            },
          },
        ],
      },
    });

    blocks.push({
      object: 'block',
      type: 'heading_2',
      heading_2: {
        rich_text: [
          {
            type: 'text',
            text: {
              content: 'Structured Notes',
            },
          },
        ],
      },
    });

    notes.structuredNotes.forEach(section => {
      const headingType = section.level <= 2 ? 'heading_3' : 'paragraph';

      blocks.push({
        object: 'block',
        type: headingType,
        [headingType]: {
          rich_text: [
            {
              type: 'text',
              text: {
                content: section.heading,
              },
            },
          ],
        },
      });

      section.content.forEach(content => {
        const bulletPoints = content.split('\n').filter(line => line.trim());

        bulletPoints.forEach(point => {
          blocks.push({
            object: 'block',
            type: 'bulleted_list_item',
            bulleted_list_item: {
              rich_text: [
                {
                  type: 'text',
                  text: {
                    content: point.replace('• ', ''),
                  },
                },
              ],
            },
          });
        });
      });
    });

    if (notes.keyConcepts.length > 0) {
      blocks.push({
        object: 'block',
        type: 'heading_2',
        heading_2: {
          rich_text: [
            {
              type: 'text',
              text: {
                content: 'Key Concepts',
              },
            },
          ],
        },
      });

      notes.keyConcepts.forEach(concept => {
        blocks.push({
          object: 'block',
          type: 'paragraph',
          paragraph: {
            rich_text: [
              {
                type: 'text',
                text: {
                  content: concept.term,
                },
                annotations: {
                  bold: true,
                },
              },
              {
                type: 'text',
                text: {
                  content: ` — ${concept.definition}`,
                },
              },
            ],
          },
        });
      });
    }

    if (notes.actionableTakeaways.length > 0) {
      blocks.push({
        object: 'block',
        type: 'heading_2',
        heading_2: {
          rich_text: [
            {
              type: 'text',
              text: {
                content: 'Actionable Takeaways',
              },
            },
          ],
        },
      });

      notes.actionableTakeaways.forEach((takeaway, index) => {
        blocks.push({
          object: 'block',
          type: 'numbered_list_item',
          numbered_list_item: {
            rich_text: [
              {
                type: 'text',
                text: {
                  content: takeaway,
                },
              },
            ],
          },
        });
      });
    }

    if (notes.usefulQuotes.length > 0) {
      blocks.push({
        object: 'block',
        type: 'heading_2',
        heading_2: {
          rich_text: [
            {
              type: 'text',
              text: {
                content: 'Useful Quotes',
              },
            },
          ],
        },
      });

      notes.usefulQuotes.forEach(quote => {
        blocks.push({
          object: 'block',
          type: 'quote',
          quote: {
            rich_text: [
              {
                type: 'text',
                text: {
                  content: quote.replace(/^["']|["']$/g, ''),
                },
              },
            ],
          },
        });
      });
    }

    return blocks;
  }

  async testConnection(): Promise<boolean> {
    if (!this.isConfigured() || !this.client) {
      return false;
    }

    try {
      await this.client.databases.retrieve({
        database_id: this.config.notionDatabaseId!,
      });
      return true;
    } catch (error) {
      logger.error({ err: error }, 'Notion connection test failed');
      return false;
    }
  }

  // Note: This method is commented out due to API compatibility issues
  // Users should create their database manually in Notion
  /*
  async createDatabase(): Promise<string | null> {
    if (!this.client || !this.config.notionApiKey) {
      throw new NotionIntegrationError('Notion API key not configured.');
    }

    try {
      const response = await this.client.databases.create({
        parent: {
          type: 'page_id',
          page_id: 'your-parent-page-id', // This would need to be provided by the user
        },
        title: [
          {
            type: 'text',
            text: {
              content: 'Learning Notes',
            },
          },
        ],
        properties: {
          'Title': {
            title: {},
          },
          'Source': {
            rich_text: {},
          },
          'URL': {
            url: {},
          },
          'Filename': {
            rich_text: {},
          },
          'Date': {
            date: {},
          },
          'Tags': {
            multi_select: {
              options: [],
            },
          },
          'Summary': {
            rich_text: {},
          },
        },
      });

      return response.id;
    } catch (error: any) {
      throw new NotionIntegrationError(`Failed to create database: ${error.message}`);
    }
  }
  */

  generateNotionPropertiesMapping(record: NotionRecord): string {
    let mapping = '## Notion Properties Mapping\n\n';
    mapping += `**Title**: ${record.title}\n`;
    mapping += `**Source**: ${record.source}\n`;
    if (record.url) mapping += `**URL**: ${record.url}\n`;
    if (record.filename) mapping += `**Filename**: ${record.filename}\n`;
    if (record.date) mapping += `**Date**: ${record.date.toDateString()}\n`;
    mapping += `**Tags**: ${record.tags.join(', ')}\n`;
    mapping += `**Summary**: ${record.summary.substring(0, 100)}${record.summary.length > 100 ? '...' : ''}\n`;

    return mapping;
  }
}
