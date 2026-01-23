#!/usr/bin/env node
/**
 * stdio MCP Server for C-RAG
 * 
 * Standalone CLI that exposes RAG tools via stdio for Continue and other clients.
 * Uses StdioServerTransport for compatibility with stdio-based MCP clients.
 * 
 * Usage: npx c-rag-mcp [--config /path/to/rag-config.yaml]
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
    CallToolRequestSchema,
    ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import * as path from 'path';
import * as fs from 'fs';

// Minimal RAG service interface for standalone mode
interface RAGSearchResult {
    filePath: string;
    startLine: number;
    endLine: number;
    content: string;
    score: number;
}

interface RAGStatus {
    indexed: boolean;
    documentCount: number;
    profile: string;
    lastIndexed: string | null;
}

// Simple HTTP client to communicate with c-rag extension's HTTP server
async function callRAGEndpoint(endpoint: string, body?: any): Promise<any> {
    const baseUrl = process.env.C_RAG_URL || 'http://localhost:3847';
    const url = `${baseUrl}${endpoint}`;

    const response = await fetch(url, {
        method: body ? 'POST' : 'GET',
        headers: { 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
    });

    if (!response.ok) {
        throw new Error(`RAG endpoint error: ${response.status} ${response.statusText}`);
    }

    return response.json();
}

async function createServer(): Promise<Server> {
    const server = new Server(
        {
            name: 'c-rag-stdio',
            version: '0.1.0',
        },
        {
            capabilities: {
                tools: {},
            },
        }
    );

    // List available tools
    server.setRequestHandler(ListToolsRequestSchema, async () => {
        return {
            tools: [
                {
                    name: 'rag_search',
                    description: 'Use RAG (Retrieval-Augmented Generation) to search the codebase semantically. Finds relevant code snippets, functions, and files based on natural language queries. Returns ranked results with file paths, line numbers, and content.',
                    inputSchema: {
                        type: 'object',
                        properties: {
                            query: {
                                type: 'string',
                                description: 'Natural language query to search for'
                            },
                            limit: {
                                type: 'number',
                                description: 'Maximum number of results to return (default: 10)'
                            }
                        },
                        required: ['query']
                    }
                },
                {
                    name: 'rag_index_status',
                    description: 'Get the status of the RAG vector index. Shows how many code chunks are indexed, the embedding profile used, and when the index was last updated.',
                    inputSchema: {
                        type: 'object',
                        properties: {}
                    }
                },
                {
                    name: 'rag_rebuild_index',
                    description: 'Rebuild the RAG vector index for the codebase. Use this when files have been added, modified, or deleted.',
                    inputSchema: {
                        type: 'object',
                        properties: {}
                    }
                }
            ]
        };
    });

    // Handle tool calls - proxy to c-rag HTTP server
    server.setRequestHandler(CallToolRequestSchema, async (request) => {
        const { name, arguments: args } = request.params;

        try {
            // Proxy to c-rag HTTP MCP endpoint
            const mcpRequest = {
                jsonrpc: '2.0',
                id: Date.now(),
                method: 'tools/call',
                params: { name, arguments: args }
            };

            const baseUrl = process.env.C_RAG_URL || 'http://localhost:3847';
            const response = await fetch(`${baseUrl}/mcp`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json'
                },
                body: JSON.stringify(mcpRequest)
            });

            if (!response.ok) {
                return {
                    content: [{
                        type: 'text',
                        text: `Error: c-rag server returned ${response.status}. Make sure c-rag VS Code extension is running.`
                    }],
                    isError: true
                };
            }

            const result = await response.json() as { error?: { message?: string }; result?: any };

            if (result.error) {
                return {
                    content: [{
                        type: 'text',
                        text: `Error: ${result.error.message || JSON.stringify(result.error)}`
                    }],
                    isError: true
                };
            }

            return result.result || {
                content: [{
                    type: 'text',
                    text: JSON.stringify(result, null, 2)
                }]
            };

        } catch (error) {
            return {
                content: [{
                    type: 'text',
                    text: `Error: ${error}. Make sure c-rag VS Code extension is running at ${process.env.C_RAG_URL || 'http://localhost:3847'}`
                }],
                isError: true
            };
        }
    });

    return server;
}

async function main() {
    console.error('[c-rag-stdio] Starting stdio MCP server...');
    console.error('[c-rag-stdio] Proxying to c-rag HTTP server at', process.env.C_RAG_URL || 'http://localhost:3847');

    const server = await createServer();
    const transport = new StdioServerTransport();

    await server.connect(transport);

    console.error('[c-rag-stdio] MCP server ready on stdio');
}

main().catch((error) => {
    console.error('[c-rag-stdio] Fatal error:', error);
    process.exit(1);
});
