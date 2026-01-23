export interface Message {
    id: string;
    role: 'user' | 'assistant';
    content: string;
    timestamp: Date;
    sources?: SearchResult[];
}

export interface SearchResult {
    id: string;
    content: string;
    file: string;
    score: number;
    startLine?: number;
    endLine?: number;
}

export interface IndexingProgress {
    current: number;
    total: number;
    phase: 'scanning' | 'chunking' | 'embedding' | 'indexing';
    currentFile?: string;
}

export interface AppConfig {
    thinkingModel: string;
    embeddingsModel: string;
    indexingProfile: 'FAST' | 'PRECISE' | 'CUSTOM';
}

export interface AppState {
    messages: Message[];
    isLoading: boolean;
    indexingProgress: IndexingProgress | null;
    config: AppConfig;
    workspacePath: string | null;
}

export interface VSCodeMessage {
    type: string;
    data?: any;
}
