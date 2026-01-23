/**
 * C-RAG: Contextual RAG VS Code Extension
 * 
 * Main extension entry point
 */
import * as vscode from 'vscode';
import { SidebarProvider } from './providers/SidebarProvider';
import { RAGService } from './services/rag-service';
import { MCPServer } from './mcp/mcp-server';
import { Logger } from './utils/Logger';

let logger: Logger;
let ragService: RAGService;
let mcpServer: MCPServer;

export function activate(context: vscode.ExtensionContext) {
    // Initialize logger
    logger = Logger.getInstance();
    const version = context.extension.packageJSON.version || 'unknown';
    logger.info(`C-RAG v${version} activating...`);

    // Initialize RAG service
    ragService = new RAGService(context);

    // Register the sidebar webview provider
    const sidebarProvider = new SidebarProvider(context.extensionUri, context, ragService);

    context.subscriptions.push(
        vscode.window.registerWebviewViewProvider(
            'c-rag.sidebarView',
            sidebarProvider,
            {
                webviewOptions: {
                    retainContextWhenHidden: true
                }
            }
        )
    );

    // Register commands
    context.subscriptions.push(
        vscode.commands.registerCommand('c-rag.openSidebar', () => {
            vscode.commands.executeCommand('workbench.view.extension.c-rag-sidebar');
        })
    );

    context.subscriptions.push(
        vscode.commands.registerCommand('c-rag.startIndex', async () => {
            logger.info('Start indexing requested');
            try {
                await ragService.startIndexing();
                vscode.window.showInformationMessage('C-RAG: Indexing complete!');
            } catch (error) {
                logger.error('Indexing failed:', error);
                vscode.window.showErrorMessage(`C-RAG: Indexing failed - ${error}`);
            }
        })
    );

    context.subscriptions.push(
        vscode.commands.registerCommand('c-rag.stopIndex', () => {
            logger.info('Stop indexing requested');
            ragService.stopIndexing();
            vscode.window.showInformationMessage('C-RAG: Indexing stopped');
        })
    );

    context.subscriptions.push(
        vscode.commands.registerCommand('c-rag.openSettings', () => {
            vscode.commands.executeCommand('workbench.action.openSettings', 'c-rag');
        })
    );

    context.subscriptions.push(
        vscode.commands.registerCommand('c-rag.showStatus', async () => {
            const status = await ragService.getStatus();
            vscode.window.showInformationMessage(
                `C-RAG Status: ${status.indexed ? 'Indexed' : 'Not indexed'} | ` +
                `${status.documentCount} chunks | Profile: ${status.profile}`
            );
        })
    );

    // Initialize RAG service and MCP server in background
    initializeServices(context).catch(error => {
        logger.error('Failed to initialize services:', error);
    });

    logger.info('C-RAG extension activated successfully');
    logger.info(`Workspace: ${vscode.workspace.workspaceFolders?.[0]?.uri.fsPath || 'No workspace'}`);
}

async function initializeServices(context: vscode.ExtensionContext): Promise<void> {
    // Initialize RAG service
    await ragService.initialize();

    // Get MCP config
    const config = vscode.workspace.getConfiguration('c-rag');
    const mcpPort = config.get<number>('mcp.port', 3847);
    const autoStart = config.get<boolean>('mcp.autoStart', true);

    // Initialize MCP server
    mcpServer = new MCPServer(ragService, { port: mcpPort });

    if (autoStart) {
        try {
            await mcpServer.start();
            logger.info(`MCP server started on port ${mcpPort}`);
        } catch (error) {
            logger.error('Failed to start MCP server:', error);
            vscode.window.showWarningMessage(
                `C-RAG: Failed to start MCP server on port ${mcpPort}. ` +
                `The port may be in use.`
            );
        }
    }
}

export function deactivate() {
    logger?.info('C-RAG extension deactivating...');

    // Stop MCP server
    if (mcpServer?.isRunning()) {
        mcpServer.stop().catch(err => {
            logger?.error('Error stopping MCP server:', err);
        });
    }

    ragService?.dispose();
}
