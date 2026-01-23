/**
 * C-RAG Configuration Types
 */

export interface CRAGConfig {
    indexing: IndexingConfig;
    embeddings?: EmbeddingsConfig;
}

export interface IndexingConfig {
    profile: 'FAST' | 'PRECISE' | 'CUSTOM';
    include: string[];
    exclude: string[];
    custom?: CustomIndexingConfig;
}

export interface CustomIndexingConfig {
    embeddingModel?: string;
    chunkingStrategy?: 'FIXED_LENGTH' | 'AST_SEMANTIC';
    hnsw?: {
        M: number;
        efConstruction: number;
    };
    maxChunkTokens?: number;
}

export interface EmbeddingsConfig {
    provider: 'builtin' | 'onnx' | 'http' | 'ollama';
    model?: string;
    httpUrl?: string;
}

export interface ThinkingConfig {
    provider: 'http' | 'ollama';
    baseUrl: string;
    model: string;
}

/**
 * RAG Engine Types
 */

export interface Document {
    id: string;
    content: string;
    filePath: string;
    language: string;
    startLine: number;
    endLine: number;
    tokens: number;
    metadata?: Record<string, any>;
}

export interface Chunk extends Document {
    vector?: number[];
    parentId?: string;
    parentName?: string;
}

export interface SearchResult {
    id: string;
    content: string;
    filePath: string;
    score: number;
    startLine: number;
    endLine: number;
    language: string;
}

export interface IndexingProgress {
    phase: 'scanning' | 'chunking' | 'embedding' | 'indexing';
    current: number;
    total: number;
    currentFile?: string;
}

export interface IndexStatus {
    indexed: boolean;
    documentCount: number;
    lastIndexed?: Date;
    profile: string;
}

/**
 * Embedding Provider Interface
 */
export interface EmbeddingProvider {
    embed(texts: string[]): Promise<number[][]>;
    embedSingle(text: string): Promise<number[]>;
    getDimension(): number;
    getName(): string;
}

/**
 * Index Profiles
 */
export interface IndexProfile {
    name: 'FAST' | 'PRECISE' | 'CUSTOM';
    embeddingModel: string;
    chunkingStrategy: 'FIXED_LENGTH' | 'AST_SEMANTIC';
    hnswConfig: {
        M: number;
        efConstruction: number;
    };
    maxChunkTokens: number;
}

export const INDEX_PROFILES: Record<string, IndexProfile> = {
    FAST: {
        name: 'FAST',
        embeddingModel: 'all-MiniLM-L6-v2',
        chunkingStrategy: 'FIXED_LENGTH',
        hnswConfig: { M: 8, efConstruction: 40 },
        maxChunkTokens: 512
    },
    PRECISE: {
        name: 'PRECISE',
        embeddingModel: 'all-MiniLM-L6-v2', // Can be upgraded to voyage-code-3
        chunkingStrategy: 'AST_SEMANTIC',
        hnswConfig: { M: 32, efConstruction: 200 },
        maxChunkTokens: 1024
    }
};
