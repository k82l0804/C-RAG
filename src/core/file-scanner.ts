/**
 * File Scanner
 * 
 * Scans workspace for files to index based on include/exclude patterns
 */

import * as fs from 'fs';
import * as path from 'path';
import { Logger } from '../utils/Logger';

export interface ScanOptions {
    include: string[];
    exclude: string[];
}

export interface ScannedFile {
    path: string;
    relativePath: string;
    size: number;
}

export class FileScanner {
    private readonly logger = Logger.getInstance();

    constructor(
        private readonly workspacePath: string,
        private readonly options: ScanOptions
    ) { }

    /**
     * Scan the workspace and return matching files
     */
    async scan(): Promise<ScannedFile[]> {
        const files: ScannedFile[] = [];

        await this.scanDirectory(this.workspacePath, files);

        this.logger.info(`Scanned ${files.length} files`);
        return files;
    }

    /**
     * Recursively scan a directory
     */
    private async scanDirectory(dirPath: string, files: ScannedFile[]): Promise<void> {
        try {
            const entries = fs.readdirSync(dirPath, { withFileTypes: true });

            for (const entry of entries) {
                const fullPath = path.join(dirPath, entry.name);
                const relativePath = path.relative(this.workspacePath, fullPath);

                // Check exclusions first (more efficient)
                if (this.isExcluded(relativePath)) {
                    continue;
                }

                if (entry.isDirectory()) {
                    await this.scanDirectory(fullPath, files);
                } else if (entry.isFile()) {
                    if (this.isIncluded(relativePath)) {
                        try {
                            const stats = fs.statSync(fullPath);
                            files.push({
                                path: fullPath,
                                relativePath,
                                size: stats.size
                            });
                        } catch {
                            // Skip files we can't read
                        }
                    }
                }
            }
        } catch (error) {
            this.logger.warn(`Failed to scan directory ${dirPath}:`, error);
        }
    }

    /**
     * Check if a path matches any include patterns
     */
    private isIncluded(relativePath: string): boolean {
        return this.options.include.some(pattern =>
            this.matchGlob(relativePath, pattern)
        );
    }

    /**
     * Check if a path matches any exclude patterns
     */
    private isExcluded(relativePath: string): boolean {
        return this.options.exclude.some(pattern =>
            this.matchGlob(relativePath, pattern)
        );
    }

    /**
     * Simple glob matching
     */
    private matchGlob(filePath: string, pattern: string): boolean {
        // Normalize paths
        const normalizedPath = filePath.replace(/\\/g, '/');
        const normalizedPattern = pattern.replace(/\\/g, '/');

        // Convert glob to regex
        let regex = normalizedPattern
            .replace(/\./g, '\\.')
            .replace(/\*\*/g, '@@DOUBLESTAR@@')
            .replace(/\*/g, '[^/]*')
            .replace(/@@DOUBLESTAR@@/g, '.*');

        // Handle patterns starting with **
        if (regex.startsWith('.*')) {
            regex = '(?:^|.*/?)' + regex.substring(2);
        }

        try {
            const re = new RegExp(`^${regex}$`);
            return re.test(normalizedPath);
        } catch {
            return false;
        }
    }
}

/**
 * Default scan options for code files
 */
export const DEFAULT_SCAN_OPTIONS: ScanOptions = {
    include: [
        '**/*.ts',
        '**/*.tsx',
        '**/*.js',
        '**/*.jsx',
        '**/*.py',
        '**/*.java',
        '**/*.go',
        '**/*.rs',
        '**/*.c',
        '**/*.cpp',
        '**/*.h',
        '**/*.cs',
        '**/*.rb',
        '**/*.php',
        '**/*.swift',
        '**/*.kt',
        '**/*.md',
        '**/*.yaml',
        '**/*.yml',
        '**/*.json'
    ],
    exclude: [
        '**/node_modules/**',
        '**/.git/**',
        '**/dist/**',
        '**/build/**',
        '**/out/**',
        '**/.next/**',
        '**/coverage/**',
        '**/__pycache__/**',
        '**/*.min.js',
        '**/*.min.css',
        '**/package-lock.json',
        '**/yarn.lock',
        '**/pnpm-lock.yaml'
    ]
};
