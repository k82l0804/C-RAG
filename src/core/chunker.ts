/**
 * Text Chunker
 * 
 * Splits text into chunks with token counting via gpt-tokenizer
 */

import { encode } from 'gpt-tokenizer';
import { Document, IndexProfile } from './types';
import { Logger } from '../utils/Logger';

export interface ChunkOptions {
    maxTokens: number;
    overlap: number;
    strategy: 'FIXED_LENGTH' | 'AST_SEMANTIC';
}

export class Chunker {
    private readonly logger = Logger.getInstance();

    constructor(private readonly options: ChunkOptions) { }

    /**
     * Chunk a document into smaller pieces
     */
    chunk(content: string, filePath: string, language: string): Document[] {
        if (this.options.strategy === 'AST_SEMANTIC') {
            // TODO: Phase 7 - Tree-sitter integration
            this.logger.debug('AST chunking not yet implemented, falling back to fixed-length');
        }

        return this.fixedLengthChunk(content, filePath, language);
    }

    /**
     * Fixed-length chunking with token-based sizing
     */
    private fixedLengthChunk(content: string, filePath: string, language: string): Document[] {
        const chunks: Document[] = [];
        const lines = content.split('\n');

        let currentChunk: string[] = [];
        let currentTokens = 0;
        let startLine = 0;

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            const lineTokens = this.countTokens(line);

            // If adding this line would exceed max tokens, save current chunk
            if (currentTokens + lineTokens > this.options.maxTokens && currentChunk.length > 0) {
                chunks.push(this.createDocument(
                    currentChunk.join('\n'),
                    filePath,
                    language,
                    startLine,
                    i - 1,
                    currentTokens
                ));

                // Start new chunk with overlap
                const overlapLines = this.getOverlapLines(currentChunk, this.options.overlap);
                currentChunk = overlapLines;
                currentTokens = this.countTokens(overlapLines.join('\n'));
                startLine = i - overlapLines.length;
            }

            currentChunk.push(line);
            currentTokens += lineTokens;
        }

        // Don't forget the last chunk
        if (currentChunk.length > 0) {
            chunks.push(this.createDocument(
                currentChunk.join('\n'),
                filePath,
                language,
                startLine,
                lines.length - 1,
                currentTokens
            ));
        }

        return chunks;
    }

    /**
     * Count tokens in text using gpt-tokenizer
     */
    countTokens(text: string): number {
        try {
            return encode(text).length;
        } catch {
            // Fallback to character-based estimate
            return Math.ceil(text.length / 4);
        }
    }

    /**
     * Get the last N lines based on token overlap
     */
    private getOverlapLines(lines: string[], targetTokens: number): string[] {
        const result: string[] = [];
        let tokens = 0;

        for (let i = lines.length - 1; i >= 0 && tokens < targetTokens; i--) {
            result.unshift(lines[i]);
            tokens += this.countTokens(lines[i]);
        }

        return result;
    }

    /**
     * Create a Document object
     */
    private createDocument(
        content: string,
        filePath: string,
        language: string,
        startLine: number,
        endLine: number,
        tokens: number
    ): Document {
        return {
            id: `${filePath}:${startLine}-${endLine}`,
            content,
            filePath,
            language,
            startLine,
            endLine,
            tokens
        };
    }

    /**
     * Detect language from file extension
     */
    static detectLanguage(filePath: string): string {
        const ext = filePath.split('.').pop()?.toLowerCase() || '';
        const langMap: Record<string, string> = {
            ts: 'typescript',
            tsx: 'typescript',
            js: 'javascript',
            jsx: 'javascript',
            py: 'python',
            java: 'java',
            kt: 'kotlin',
            go: 'go',
            rs: 'rust',
            c: 'c',
            cpp: 'cpp',
            h: 'c',
            hpp: 'cpp',
            cs: 'csharp',
            rb: 'ruby',
            php: 'php',
            swift: 'swift',
            md: 'markdown',
            json: 'json',
            yaml: 'yaml',
            yml: 'yaml',
            xml: 'xml',
            html: 'html',
            css: 'css',
            sql: 'sql',
            sh: 'shell',
            bash: 'shell'
        };
        return langMap[ext] || 'text';
    }
}

/**
 * Create a chunker from an index profile
 */
export function createChunker(profile: IndexProfile): Chunker {
    return new Chunker({
        maxTokens: profile.maxChunkTokens,
        overlap: Math.floor(profile.maxChunkTokens * 0.1), // 10% overlap
        strategy: profile.chunkingStrategy
    });
}
