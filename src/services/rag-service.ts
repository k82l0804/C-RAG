/**
 * RAG Service - VS Code Extension Integration
 * 
 * Provides a high-level interface for the RAG engine within VS Code
 */

import * as vscode from 'vscode';
import * as path from 'path';
import { RAGEngine, RAGEngineOptions } from '../core/rag-engine';
import { SearchResult, IndexStatus, IndexingProgress } from '../core/types';
import { Logger } from '../utils/Logger';

export class RAGService {
    private engine: RAGEngine | null = null;
    private readonly logger = Logger.getInstance();
    private readonly context: vscode.ExtensionContext;
    private progressCallback?: (progress: IndexingProgress) => void;

    constructor(context: vscode.ExtensionContext) {
        this.context = context;
    }

    /**
     * Initialize the RAG service for the current workspace
     */
    async initialize(): Promise<void> {
        const workspacePath = this.getWorkspacePath();
        if (!workspacePath) {
            this.logger.warn('No workspace folder open');
            return;
        }

        const config = vscode.workspace.getConfiguration('c-rag');
        const profile = config.get<string>('indexing.profile', 'FAST');
        const embeddingProvider = config.get<string>('embeddings.provider', 'builtin');
        const httpUrl = config.get<string>('embeddings.httpUrl', '');

        // Storage path in workspace folder (visible to user)
        const storagePath = path.join(workspacePath, '.c-rag');

        // Extension path for bundled models
        const extensionPath = this.context.extensionUri.fsPath;

        const options: RAGEngineOptions = {
            workspacePath,
            storagePath,
            extensionPath,
            profile: profile as 'FAST' | 'PRECISE' | 'CUSTOM',
            embeddingProvider,
            embeddingOptions: {
                httpUrl: httpUrl || undefined
            }
        };

        this.engine = new RAGEngine(options);

        if (this.progressCallback) {
            this.engine.onProgress(this.progressCallback);
        }

        await this.engine.initialize();
        this.logger.info(`RAG service initialized for workspace: ${workspacePath}`);
    }

    /**
     * Set progress callback
     */
    onProgress(callback: (progress: IndexingProgress) => void): void {
        this.progressCallback = callback;
        if (this.engine) {
            this.engine.onProgress(callback);
        }
    }

    /**
     * Start indexing the workspace
     */
    async startIndexing(): Promise<void> {
        if (!this.engine) {
            await this.initialize();
        }

        if (this.engine) {
            this.logger.info('Starting indexing...');
            await this.engine.index();
        }
    }

    /**
     * Stop indexing
     */
    stopIndexing(): void {
        if (this.engine) {
            this.engine.stopIndexing();
        }
    }

    /**
     * Search the index
     */
    async search(query: string, limit: number = 10): Promise<SearchResult[]> {
        if (!this.engine) {
            this.logger.warn('RAG engine not initialized');
            return [];
        }

        return this.engine.search(query, limit);
    }

    /**
     * Get index status
     */
    async getStatus(): Promise<IndexStatus> {
        if (!this.engine) {
            return {
                indexed: false,
                documentCount: 0,
                profile: 'FAST'
            };
        }

        return this.engine.getStatus();
    }

    /**
     * Check if indexing is in progress
     */
    isIndexing(): boolean {
        return this.engine?.isIndexingInProgress() || false;
    }

    /**
     * Get the current workspace path
     */
    private getWorkspacePath(): string | undefined {
        const folders = vscode.workspace.workspaceFolders;
        return folders?.[0]?.uri.fsPath;
    }

    /**
     * Get a unique ID for the current workspace
     */
    private getWorkspaceId(): string {
        const workspacePath = this.getWorkspacePath();
        if (!workspacePath) {
            return 'default';
        }

        // Create a simple hash of the workspace path
        let hash = 0;
        for (let i = 0; i < workspacePath.length; i++) {
            const char = workspacePath.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash; // Convert to 32-bit integer
        }
        return `workspace_${Math.abs(hash).toString(16)}`;
    }

    /**
     * Dispose the service
     */
    async dispose(): Promise<void> {
        if (this.engine) {
            await this.engine.close();
            this.engine = null;
        }
    }
}
