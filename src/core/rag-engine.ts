/**
 * RAG Engine - Main orchestrator for indexing and search
 */

import * as fs from 'fs';
import * as path from 'path';
import { VectorStore } from './vector-store';
import { Chunker, createChunker } from './chunker';
import { FileScanner, DEFAULT_SCAN_OPTIONS, ScanOptions } from './file-scanner';
import { createEmbeddingProvider } from './embedding-provider';
import {
    Chunk,
    SearchResult,
    IndexStatus,
    IndexingProgress,
    IndexProfile,
    INDEX_PROFILES,
    EmbeddingProvider
} from './types';
import { Logger } from '../utils/Logger';

export interface RAGEngineOptions {
    workspacePath: string;
    storagePath: string;
    extensionPath?: string;
    profile?: 'FAST' | 'PRECISE' | 'CUSTOM';
    embeddingProvider?: string;
    embeddingOptions?: {
        httpUrl?: string;
        model?: string;
    };
    scanOptions?: ScanOptions;
}

export class RAGEngine {
    private vectorStore: VectorStore | null = null;
    private embeddingProvider: EmbeddingProvider | null = null;
    private chunker: Chunker | null = null;
    private readonly logger = Logger.getInstance();
    private readonly profile: IndexProfile;
    private isIndexing = false;
    private progressCallback?: (progress: IndexingProgress) => void;

    constructor(private readonly options: RAGEngineOptions) {
        this.profile = INDEX_PROFILES[options.profile || 'FAST'];
    }

    /**
     * Initialize the RAG engine
     */
    async initialize(): Promise<void> {
        this.logger.info('Initializing RAG engine...');

        // Create embedding provider
        this.embeddingProvider = createEmbeddingProvider(
            this.options.embeddingProvider || 'builtin',
            {
                ...this.options.embeddingOptions,
                extensionPath: this.options.extensionPath
            }
        );
        this.logger.info(`Using embedding provider: ${this.embeddingProvider.getName()}`);

        // Create chunker
        this.chunker = createChunker(this.profile);
        this.logger.info(`Using chunking strategy: ${this.profile.chunkingStrategy}`);

        // Initialize vector store
        const dbPath = path.join(this.options.storagePath, 'lancedb');
        this.vectorStore = new VectorStore({
            dbPath,
            dimension: this.embeddingProvider.getDimension()
        });
        await this.vectorStore.initialize();

        this.logger.info('RAG engine initialized');
    }

    /**
     * Set progress callback for indexing updates
     */
    onProgress(callback: (progress: IndexingProgress) => void): void {
        this.progressCallback = callback;
    }

    /**
     * Index the workspace
     */
    async index(): Promise<void> {
        if (this.isIndexing) {
            this.logger.warn('Indexing already in progress');
            return;
        }

        if (!this.vectorStore || !this.embeddingProvider || !this.chunker) {
            throw new Error('RAG engine not initialized');
        }

        this.isIndexing = true;

        try {
            // Clear existing index
            await this.vectorStore.clear();

            // Phase 1: Scan files
            this.reportProgress({ phase: 'scanning', current: 0, total: 0 });

            const scanner = new FileScanner(
                this.options.workspacePath,
                this.options.scanOptions || DEFAULT_SCAN_OPTIONS
            );
            const files = await scanner.scan();

            this.logger.info(`Found ${files.length} files to index`);

            // Phase 2: Chunk files
            this.reportProgress({ phase: 'chunking', current: 0, total: files.length });

            const allChunks: Chunk[] = [];
            for (let i = 0; i < files.length; i++) {
                const file = files[i];

                try {
                    const content = fs.readFileSync(file.path, 'utf-8');
                    const language = Chunker.detectLanguage(file.path);
                    const documents = this.chunker.chunk(content, file.relativePath, language);

                    allChunks.push(...documents.map(doc => ({
                        ...doc,
                        vector: undefined
                    })));
                } catch (error) {
                    this.logger.warn(`Failed to chunk ${file.relativePath}:`, error);
                }

                this.reportProgress({
                    phase: 'chunking',
                    current: i + 1,
                    total: files.length,
                    currentFile: file.relativePath
                });
            }

            this.logger.info(`Created ${allChunks.length} chunks from ${files.length} files`);

            // Phase 3: Generate embeddings
            this.reportProgress({ phase: 'embedding', current: 0, total: allChunks.length });

            const batchSize = 32;
            for (let i = 0; i < allChunks.length; i += batchSize) {
                const batch = allChunks.slice(i, i + batchSize);
                const texts = batch.map(c => c.content);

                const embeddings = await this.embeddingProvider.embed(texts);

                for (let j = 0; j < batch.length; j++) {
                    batch[j].vector = embeddings[j];
                }

                this.reportProgress({
                    phase: 'embedding',
                    current: Math.min(i + batchSize, allChunks.length),
                    total: allChunks.length
                });
            }

            // Phase 4: Store in vector database
            this.reportProgress({ phase: 'indexing', current: 0, total: allChunks.length });

            await this.vectorStore.addChunks(allChunks);

            this.reportProgress({ phase: 'indexing', current: allChunks.length, total: allChunks.length });

            this.logger.info('Indexing complete');

        } finally {
            this.isIndexing = false;
        }
    }

    /**
     * Search the index
     */
    async search(query: string, limit: number = 10): Promise<SearchResult[]> {
        if (!this.vectorStore || !this.embeddingProvider) {
            throw new Error('RAG engine not initialized');
        }

        this.logger.info(`Searching: "${query}"`);

        // Generate query embedding
        const queryVector = await this.embeddingProvider.embedSingle(query);

        // Search vector store
        const results = await this.vectorStore.search(queryVector, limit);

        this.logger.info(`Found ${results.length} results`);
        return results;
    }

    /**
     * Get index status
     */
    async getStatus(): Promise<IndexStatus> {
        if (!this.vectorStore) {
            return {
                indexed: false,
                documentCount: 0,
                profile: this.profile.name
            };
        }

        const status = await this.vectorStore.getStatus();
        return {
            ...status,
            profile: this.profile.name
        };
    }

    /**
     * Check if indexing is in progress
     */
    isIndexingInProgress(): boolean {
        return this.isIndexing;
    }

    /**
     * Stop indexing (not fully implemented - would need cancellation tokens)
     */
    stopIndexing(): void {
        this.isIndexing = false;
        this.logger.info('Indexing stop requested');
    }

    /**
     * Close the engine
     */
    async close(): Promise<void> {
        if (this.vectorStore) {
            await this.vectorStore.close();
        }
        this.logger.info('RAG engine closed');
    }

    /**
     * Report progress to callback
     */
    private reportProgress(progress: IndexingProgress): void {
        if (this.progressCallback) {
            this.progressCallback(progress);
        }
    }
}
