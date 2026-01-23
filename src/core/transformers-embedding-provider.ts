/**
 * TransformersJS Embedding Provider
 * 
 * Uses Hugging Face Transformers.js for local CPU embeddings.
 * Model: all-MiniLM-L6-v2 (384 dimensions) - bundled with extension
 */

import { EmbeddingProvider } from './types';
import { Logger } from '../utils/Logger';
import * as path from 'path';
import * as fs from 'fs';

// Lazy-loaded pipeline instance (shared across all providers)
let pipelineInstance: any = null;
let transformersModule: any = null;
let modelLoaded = false;

export class TransformersJsEmbeddingProvider implements EmbeddingProvider {
    private readonly dimension = 384;
    private readonly logger = Logger.getInstance();
    private extensionPath: string;

    constructor(extensionPath: string) {
        this.extensionPath = extensionPath;
    }

    /**
     * Get the path to the bundled model
     */
    private getModelPath(): string {
        return path.join(this.extensionPath, 'models', 'all-MiniLM-L6-v2');
    }

    /**
     * Initialize the pipeline (lazy loading)
     */
    private async ensurePipeline(): Promise<any> {
        if (pipelineInstance) {
            return pipelineInstance;
        }

        const modelPath = this.getModelPath();

        // Check if model exists
        if (!fs.existsSync(modelPath)) {
            throw new Error(`Model not found at ${modelPath}. Please ensure the model is bundled with the extension.`);
        }

        // Log model directory contents for debugging
        try {
            const modelFiles = fs.readdirSync(modelPath);
            this.logger.info(`Model directory contents: ${modelFiles.join(', ')}`);
        } catch (e) {
            this.logger.warn(`Could not read model directory: ${e}`);
        }

        this.logger.info(`Loading TransformersJS model from: ${modelPath}`);
        const startTime = Date.now();

        try {
            // Dynamic import of @huggingface/transformers
            if (!transformersModule) {
                transformersModule = await import('@huggingface/transformers');
            }

            const { pipeline, env } = transformersModule;

            // Configure for local-only operation (no internet)
            env.useBrowserCache = false;
            env.allowLocalModels = true;
            env.allowRemoteModels = false;
            env.localModelPath = path.dirname(modelPath);

            // Create the feature-extraction pipeline using local model
            pipelineInstance = await pipeline(
                'feature-extraction',
                modelPath,  // Use local path directly
                {
                    local_files_only: true,
                    device: 'cpu'
                }
            );

            modelLoaded = true;
            const elapsed = Date.now() - startTime;
            this.logger.info(`TransformersJS model loaded in ${elapsed}ms`);

            return pipelineInstance;

        } catch (error) {
            // Properly serialize error for logging
            const errorMsg = error instanceof Error
                ? `${error.message}\n${error.stack}`
                : String(error);
            this.logger.error(`Failed to load TransformersJS model: ${errorMsg}`);
            throw error;
        }
    }

    async embed(texts: string[]): Promise<number[][]> {
        const extractor = await this.ensurePipeline();

        if (texts.length === 0) {
            return [];
        }

        const embeddings: number[][] = [];
        const startTime = Date.now();

        // Process one at a time to avoid memory issues and keep UI responsive
        for (let i = 0; i < texts.length; i++) {
            const text = texts[i];

            try {
                const output = await extractor(text, {
                    pooling: 'mean',
                    normalize: true
                });

                // Convert tensor to array
                const embedding = Array.from(output.data as Float32Array);
                embeddings.push(embedding);

                // Yield to event loop every 10 items to keep UI responsive
                if (i % 10 === 0 && i > 0) {
                    await new Promise(resolve => setTimeout(resolve, 1));
                }
            } catch (error) {
                this.logger.error(`Failed to embed text at index ${i}:`, error);
                // Return zero vector as fallback
                embeddings.push(new Array(this.dimension).fill(0));
            }
        }

        if (texts.length > 1) {
            const elapsed = Date.now() - startTime;
            const perText = (elapsed / texts.length).toFixed(1);
            this.logger.debug(`Embedded ${texts.length} texts in ${elapsed}ms (${perText}ms/text)`);
        }

        return embeddings;
    }

    async embedSingle(text: string): Promise<number[]> {
        const results = await this.embed([text]);
        return results[0];
    }

    getDimension(): number {
        return this.dimension;
    }

    getName(): string {
        return `transformers.js:all-MiniLM-L6-v2${modelLoaded ? '' : ' (loading...)'}`;
    }
}
