/**
 * Built-in CPU Embedding Provider
 * 
 * Uses a simple averaging approach for MVP, will be upgraded to TransformersJS
 * when the ONNX model is bundled.
 */

import { EmbeddingProvider } from './types';
import { Logger } from '../utils/Logger';

/**
 * Simple embedding provider using character n-gram hashing
 * This is a temporary placeholder until TransformersJS is integrated
 */
export class SimpleEmbeddingProvider implements EmbeddingProvider {
    private readonly dimension = 384; // Same as all-MiniLM-L6-v2
    private readonly logger = Logger.getInstance();

    async embed(texts: string[]): Promise<number[][]> {
        return texts.map(text => this.hashToVector(text));
    }

    async embedSingle(text: string): Promise<number[]> {
        return this.hashToVector(text);
    }

    getDimension(): number {
        return this.dimension;
    }

    getName(): string {
        return 'simple-hash (placeholder)';
    }

    /**
     * Convert text to a pseudo-embedding using character n-gram hashing
     * This is NOT a real embedding - just for testing the pipeline
     */
    private hashToVector(text: string): number[] {
        const vector = new Array(this.dimension).fill(0);
        const normalized = text.toLowerCase().trim();

        // Simple character-level hashing
        for (let i = 0; i < normalized.length; i++) {
            const char = normalized.charCodeAt(i);
            const idx = char % this.dimension;
            vector[idx] += 1;
        }

        // Bigram hashing
        for (let i = 0; i < normalized.length - 1; i++) {
            const bigram = normalized.charCodeAt(i) * 256 + normalized.charCodeAt(i + 1);
            const idx = bigram % this.dimension;
            vector[idx] += 0.5;
        }

        // Normalize to unit vector
        const magnitude = Math.sqrt(vector.reduce((sum, v) => sum + v * v, 0));
        if (magnitude > 0) {
            for (let i = 0; i < vector.length; i++) {
                vector[i] /= magnitude;
            }
        }

        return vector;
    }
}

/**
 * HTTP-based embedding provider for external APIs
 */
export class HttpEmbeddingProvider implements EmbeddingProvider {
    private readonly logger = Logger.getInstance();
    private dimension = 384;

    constructor(
        private readonly baseUrl: string,
        private readonly model: string
    ) { }

    async embed(texts: string[]): Promise<number[][]> {
        try {
            const response = await fetch(`${this.baseUrl}/embeddings`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    model: this.model,
                    input: texts
                })
            });

            if (!response.ok) {
                throw new Error(`HTTP ${response.status}: ${response.statusText}`);
            }

            const data = await response.json() as any;
            const embeddings = data.data.map((d: any) => d.embedding);

            if (embeddings.length > 0) {
                this.dimension = embeddings[0].length;
            }

            return embeddings;
        } catch (error) {
            this.logger.error('HTTP embedding failed:', error);
            throw error;
        }
    }

    async embedSingle(text: string): Promise<number[]> {
        const results = await this.embed([text]);
        return results[0];
    }

    getDimension(): number {
        return this.dimension;
    }

    getName(): string {
        return `http:${this.model}`;
    }
}

/**
 * Factory function to create the appropriate embedding provider
 */
export function createEmbeddingProvider(
    provider: string,
    options?: { httpUrl?: string; model?: string; extensionPath?: string }
): EmbeddingProvider {
    switch (provider) {
        case 'builtin':
            // Use TransformersJS if extensionPath provided, else fallback
            if (options?.extensionPath) {
                // Dynamic import to avoid loading TransformersJS unless needed
                const { TransformersJsEmbeddingProvider } = require('./transformers-embedding-provider');
                return new TransformersJsEmbeddingProvider(options.extensionPath);
            }
            return new SimpleEmbeddingProvider();

        case 'onnx':
            // Direct ONNX runtime (fallback to simple for now)
            return new SimpleEmbeddingProvider();

        case 'http':
            if (!options?.httpUrl) {
                throw new Error('HTTP embedding provider requires httpUrl');
            }
            return new HttpEmbeddingProvider(
                options.httpUrl,
                options.model || 'text-embedding-3-small'
            );

        default:
            return new SimpleEmbeddingProvider();
    }
}

