/**
 * Vector Store - LanceDB Integration
 * 
 * Provides vector storage and search using LanceDB embedded database
 * Based on rag-mcp-lite's working implementation
 */

import * as lancedb from '@lancedb/lancedb';
import * as arrow from 'apache-arrow';
import { Chunk, SearchResult, IndexStatus } from './types';
import { Logger } from '../utils/Logger';
import * as path from 'path';
import * as fs from 'fs';

const TABLE_NAME = 'chunks';

export interface VectorStoreOptions {
    dbPath: string;
    dimension: number;
}

export class VectorStore {
    private db: lancedb.Connection | null = null;
    private table: lancedb.Table | null = null;
    private readonly logger = Logger.getInstance();

    constructor(private readonly options: VectorStoreOptions) { }

    /**
     * Initialize the vector store
     */
    async initialize(): Promise<void> {
        try {
            // Ensure directory exists
            if (!fs.existsSync(this.options.dbPath)) {
                fs.mkdirSync(this.options.dbPath, { recursive: true });
            }

            this.db = await lancedb.connect(this.options.dbPath);
            this.logger.info(`Vector store connected at ${this.options.dbPath}`);

            // Try to open existing table
            const tableNames = await this.db.tableNames();
            if (tableNames.includes(TABLE_NAME)) {
                this.table = await this.db.openTable(TABLE_NAME);
                const count = await this.table.countRows();
                this.logger.info(`Opened existing table: ${TABLE_NAME} (${count} rows)`);
            }
        } catch (error) {
            this.logger.error('Failed to initialize vector store:', error);
            throw error;
        }
    }

    /**
     * Add chunks to the vector store
     */
    async addChunks(chunks: Chunk[]): Promise<void> {
        if (!this.db) {
            throw new Error('Vector store not initialized');
        }

        if (chunks.length === 0) {
            return;
        }

        const dimension = chunks[0].vector?.length || this.options.dimension;

        // Build data with plain arrays for embeddings (like rag-mcp-lite)
        const data = chunks.map((chunk, idx) => ({
            id: `${Date.now()}_${idx}`,
            content: chunk.content,
            embedding: chunk.vector ? Array.from(chunk.vector) : new Array(dimension).fill(0),
            file_path: chunk.filePath,
            language: chunk.language,
            start_line: chunk.startLine,
            end_line: chunk.endLine,
            tokens: chunk.tokens
        }));

        try {
            // Create Arrow schema with proper vector column (like rag-mcp-lite)
            const schema = new arrow.Schema([
                new arrow.Field('id', new arrow.Utf8()),
                new arrow.Field('content', new arrow.Utf8()),
                new arrow.Field('embedding', new arrow.FixedSizeList(
                    dimension,
                    new arrow.Field('item', new arrow.Float32())
                )),
                new arrow.Field('file_path', new arrow.Utf8()),
                new arrow.Field('language', new arrow.Utf8()),
                new arrow.Field('start_line', new arrow.Int32()),
                new arrow.Field('end_line', new arrow.Int32()),
                new arrow.Field('tokens', new arrow.Int32())
            ]);

            // Use makeArrowTable with explicit schema
            const arrowTable = lancedb.makeArrowTable(data, { schema });

            if (!this.table) {
                // Create new table
                this.table = await this.db.createTable(TABLE_NAME, arrowTable, {
                    mode: 'overwrite'
                });
                this.logger.info(`Created table with ${data.length} chunks (dim: ${dimension})`);
            } else {
                // Add to existing table
                await this.table.add(arrowTable);
                this.logger.info(`Added ${data.length} chunks to table`);
            }
        } catch (error) {
            this.logger.error('Failed to add chunks:', error);
            throw error;
        }
    }

    /**
     * Search for similar chunks
     */
    async search(queryVector: number[], limit: number = 10): Promise<SearchResult[]> {
        if (!this.table) {
            this.logger.warn('No table exists for search');
            return [];
        }

        try {
            // Use Float32Array for the query vector as required by LanceDB
            const queryFloat32 = new Float32Array(queryVector);

            // LanceDB v0.4+ API: vectorSearch -> column -> limit
            const results = await this.table
                .vectorSearch(queryFloat32)
                .column('embedding')
                .limit(limit)
                .toArray();

            this.logger.debug(`Search returned ${results.length} results`);

            // Convert to SearchResult format
            // LanceDB returns _distance (L2 distance by default)
            return results.map((row: any) => {
                const distance = row._distance || 0;
                const similarity = 1 / (1 + distance);

                return {
                    id: row.id as string,
                    content: row.content as string,
                    filePath: row.file_path as string,
                    score: similarity,
                    startLine: row.start_line as number,
                    endLine: row.end_line as number,
                    language: row.language as string
                };
            });
        } catch (error) {
            this.logger.error('Search failed:', error);
            throw error;
        }
    }

    /**
     * Get index status
     */
    async getStatus(): Promise<IndexStatus> {
        if (!this.table) {
            return {
                indexed: false,
                documentCount: 0,
                profile: 'FAST'
            };
        }

        try {
            const count = await this.table.countRows();
            return {
                indexed: count > 0,
                documentCount: count,
                lastIndexed: new Date(),
                profile: 'FAST'
            };
        } catch (error) {
            this.logger.error('Failed to get status:', error);
            return {
                indexed: false,
                documentCount: 0,
                profile: 'FAST'
            };
        }
    }

    /**
     * Clear the index
     */
    async clear(): Promise<void> {
        if (this.db) {
            try {
                const tableNames = await this.db.tableNames();
                if (tableNames.includes(TABLE_NAME)) {
                    await this.db.dropTable(TABLE_NAME);
                    this.table = null;
                    this.logger.info('Index cleared');
                }
            } catch (error) {
                this.logger.error('Failed to clear index:', error);
                throw error;
            }
        }
    }

    /**
     * Close the connection
     */
    async close(): Promise<void> {
        this.table = null;
        this.db = null;
        this.logger.info('Vector store closed');
    }
}
