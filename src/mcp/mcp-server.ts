/**
 * MCP Server for C-RAG
 * 
 * Exposes RAG tools via Streamable HTTP for Cline and Continue integration.
 * Uses the official @modelcontextprotocol/sdk with the modern StreamableHTTP transport.
 * 
 * Key: Each client session gets its own Server + Transport instance.
 */

import * as http from 'http';
import express, { Request, Response } from 'express';
import cors from 'cors';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import {
    CallToolRequestSchema,
    ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';

import { RAGService } from '../services/rag-service';
import { Logger } from '../utils/Logger';

export interface MCPServerOptions {
    port: number;
}

interface SessionData {
    server: Server;
    transport: StreamableHTTPServerTransport;
}

export class MCPServer {
    private app: express.Application | null = null;
    private httpServer: http.Server | null = null;
    private sessions: Map<string, SessionData> = new Map();
    private readonly logger = Logger.getInstance();

    constructor(
        private readonly ragService: RAGService,
        private readonly options: MCPServerOptions
    ) { }

    /**
     * Create a new MCP server instance for a session
     */
    private createServerInstance(): Server {
        const server = new Server(
            {
                name: 'c-rag',
                version: '0.1.0',
            },
            {
                capabilities: {
                    tools: {},
                },
            }
        );

        this.setupToolHandlers(server);
        return server;
    }

    /**
     * Set up MCP tool handlers on a server instance
     */
    private setupToolHandlers(server: Server): void {
        // List available tools
        server.setRequestHandler(ListToolsRequestSchema, async () => {
            return {
                tools: [
                    {
                        name: 'rag_search',
                        description: 'Use RAG (Retrieval-Augmented Generation) to search the codebase semantically. Finds relevant code snippets, functions, and files based on natural language queries. Returns ranked results with file paths, line numbers, and content. NOT a git command.',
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
                        description: 'Get the status of the RAG vector index. Shows how many code chunks are indexed, the embedding profile used, and when the index was last updated. Use this to check if the codebase has been indexed for RAG search.',
                        inputSchema: {
                            type: 'object',
                            properties: {}
                        }
                    },
                    {
                        name: 'rag_rebuild_index',
                        description: 'Rebuild the RAG vector index for the codebase. Use this when files have been added, modified, or deleted and you want to update the semantic search index. This is a background operation.',
                        inputSchema: {
                            type: 'object',
                            properties: {}
                        }
                    }
                ]
            };
        });

        // Handle tool calls
        server.setRequestHandler(CallToolRequestSchema, async (request) => {
            const { name, arguments: args } = request.params;
            this.logger.info(`MCP tool call: ${name}`);

            try {
                switch (name) {
                    case 'rag_search': {
                        const query = (args as any)?.query;
                        const limit = (args as any)?.limit || 10;

                        if (!query) {
                            return {
                                content: [{
                                    type: 'text',
                                    text: 'Error: query parameter is required'
                                }],
                                isError: true
                            };
                        }

                        const results = await this.ragService.search(query, limit);

                        // Format results for LLM consumption
                        const formattedResults = results.map((r, i) => ({
                            rank: i + 1,
                            file: r.filePath,
                            lines: `${r.startLine}-${r.endLine}`,
                            score: r.score.toFixed(3),
                            content: r.content.substring(0, 500) + (r.content.length > 500 ? '...' : '')
                        }));

                        return {
                            content: [{
                                type: 'text',
                                text: JSON.stringify({
                                    query,
                                    resultCount: results.length,
                                    results: formattedResults
                                }, null, 2)
                            }]
                        };
                    }

                    case 'rag_index_status': {
                        const status = await this.ragService.getStatus();
                        return {
                            content: [{
                                type: 'text',
                                text: JSON.stringify({
                                    indexed: status.indexed,
                                    documentCount: status.documentCount,
                                    profile: status.profile,
                                    lastIndexed: status.lastIndexed
                                }, null, 2)
                            }]
                        };
                    }

                    case 'rag_rebuild_index': {
                        // Start indexing in background
                        this.ragService.startIndexing().catch(err => {
                            this.logger.error('Background indexing failed:', err);
                        });

                        return {
                            content: [{
                                type: 'text',
                                text: 'Indexing started in background. Use rag_index_status to check progress.'
                            }]
                        };
                    }

                    default:
                        return {
                            content: [{
                                type: 'text',
                                text: `Unknown tool: ${name}`
                            }],
                            isError: true
                        };
                }
            } catch (error) {
                this.logger.error(`Tool ${name} failed:`, error);
                return {
                    content: [{
                        type: 'text',
                        text: `Error: ${error}`
                    }],
                    isError: true
                };
            }
        });
    }

    /**
     * Start the MCP server
     */
    async start(): Promise<void> {
        if (this.httpServer) {
            this.logger.warn('MCP server already running');
            return;
        }

        this.app = express();
        this.app.use(cors());
        // Note: Don't use express.json() - transport handles its own body parsing

        // Main MCP endpoint - creates per-session server instances
        this.app.post('/mcp', async (req: Request, res: Response) => {
            this.logger.debug('POST /mcp');

            try {
                // Check for session ID - if present, reuse existing session
                const sessionId = req.headers['mcp-session-id'] as string;

                let sessionData = sessionId ? this.sessions.get(sessionId) : undefined;

                if (!sessionData) {
                    // Create new server + transport for this session
                    const newSessionId = `session-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

                    const transport = new StreamableHTTPServerTransport({
                        sessionIdGenerator: () => newSessionId
                    });

                    const server = this.createServerInstance();
                    await server.connect(transport);

                    sessionData = { server, transport };
                    this.sessions.set(newSessionId, sessionData);

                    this.logger.info(`New MCP session created: ${newSessionId}`);
                }

                await sessionData.transport.handleRequest(req, res);
            } catch (error: any) {
                this.logger.error('Error handling MCP POST:', error);
                if (!res.headersSent) {
                    res.status(500).json({
                        jsonrpc: '2.0',
                        error: { code: -32603, message: error.message },
                        id: null
                    });
                }
            }
        });

        // GET for SSE streams (optional, for clients that prefer SSE)
        this.app.get('/mcp', async (req: Request, res: Response) => {
            this.logger.debug('GET /mcp');

            const sessionId = req.headers['mcp-session-id'] as string;

            if (!sessionId) {
                // No session - return 405 to indicate "use POST to initialize first"
                res.status(405).json({
                    jsonrpc: '2.0',
                    error: { code: -32000, message: 'Method Not Allowed: Use POST to initialize session' },
                    id: null
                });
                return;
            }

            const sessionData = this.sessions.get(sessionId);
            if (!sessionData) {
                res.status(404).json({
                    jsonrpc: '2.0',
                    error: { code: -32000, message: 'Session not found' },
                    id: null
                });
                return;
            }

            try {
                await sessionData.transport.handleRequest(req, res);
            } catch (error: any) {
                this.logger.error('Error handling MCP GET:', error);
                if (!res.headersSent) {
                    res.status(500).json({ error: error.message });
                }
            }
        });

        // DELETE to end a session
        this.app.delete('/mcp', async (req: Request, res: Response) => {
            const sessionId = req.headers['mcp-session-id'] as string;

            if (sessionId && this.sessions.has(sessionId)) {
                const sessionData = this.sessions.get(sessionId)!;
                await sessionData.server.close();
                this.sessions.delete(sessionId);
                this.logger.info(`Session closed: ${sessionId}`);
            }

            res.status(200).json({ status: 'ok' });
        });

        // Health check endpoint
        this.app.get('/health', (_req: Request, res: Response) => {
            res.json({
                status: 'ok',
                service: 'c-rag',
                version: '0.1.0',
                transport: 'streamable-http',
                activeSessions: this.sessions.size
            });
        });

        // Root - server info
        this.app.get('/', (_req: Request, res: Response) => {
            res.json({
                name: 'C-RAG MCP Server',
                version: '0.1.0',
                protocol: 'mcp',
                transport: 'streamable-http',
                endpoints: {
                    mcp: '/mcp',
                    health: '/health'
                }
            });
        });

        return new Promise((resolve, reject) => {
            this.httpServer = this.app!.listen(this.options.port, () => {
                this.logger.info(`MCP server listening on port ${this.options.port}`);
                this.logger.info(`  MCP endpoint: http://localhost:${this.options.port}/mcp`);
                resolve();
            });

            this.httpServer.on('error', (error: any) => {
                if (error.code === 'EADDRINUSE') {
                    this.logger.error(`Port ${this.options.port} is already in use`);
                }
                reject(error);
            });
        });
    }

    /**
     * Stop the MCP server
     */
    async stop(): Promise<void> {
        // Close all sessions
        for (const [sessionId, sessionData] of this.sessions) {
            try {
                await sessionData.server.close();
            } catch (err) {
                this.logger.error(`Error closing session ${sessionId}:`, err);
            }
        }
        this.sessions.clear();

        if (this.httpServer) {
            return new Promise((resolve) => {
                this.httpServer!.close(() => {
                    this.logger.info('MCP server stopped');
                    this.httpServer = null;
                    this.app = null;
                    resolve();
                });
            });
        }
    }

    /**
     * Check if server is running
     */
    isRunning(): boolean {
        return this.httpServer !== null;
    }
}
