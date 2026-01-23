/**
 * Sidebar Webview Provider for C-RAG
 * 
 * Manages the React-based sidebar UI and communication with the extension
 */
import * as vscode from 'vscode';
import { RAGService } from '../services/rag-service';
import { Logger } from '../utils/Logger';

export class SidebarProvider implements vscode.WebviewViewProvider {
    private _view?: vscode.WebviewView;
    private readonly logger = Logger.getInstance();

    constructor(
        private readonly extensionUri: vscode.Uri,
        private readonly context: vscode.ExtensionContext,
        private readonly ragService: RAGService
    ) {
        // Set up progress callback
        this.ragService.onProgress((progress) => {
            this.postMessage({
                type: 'indexing:progress',
                data: progress
            });
        });
    }

    public resolveWebviewView(
        webviewView: vscode.WebviewView,
        _context: vscode.WebviewViewResolveContext,
        _token: vscode.CancellationToken
    ): void | Thenable<void> {
        this._view = webviewView;

        webviewView.webview.options = {
            enableScripts: true,
            localResourceRoots: [
                vscode.Uri.joinPath(this.extensionUri, 'webview', 'dist'),
                vscode.Uri.joinPath(this.extensionUri, 'media')
            ]
        };

        webviewView.webview.html = this.getHtmlContent(webviewView.webview);

        // Handle messages from the webview
        webviewView.webview.onDidReceiveMessage(
            (message) => this.handleMessage(message),
            undefined,
            this.context.subscriptions
        );

        this.logger.info('Sidebar webview initialized');
    }

    /**
     * Send a message to the webview
     */
    public postMessage(message: any): void {
        if (this._view) {
            this._view.webview.postMessage(message);
        }
    }

    /**
     * Handle incoming messages from the webview
     */
    private async handleMessage(message: any): Promise<void> {
        this.logger.debug('Received message from webview:', message);

        switch (message.type) {
            case 'ready':
                this.logger.info('Webview ready');
                await this.sendInitialState();
                break;

            case 'search':
                await this.handleSearch(message.query);
                break;

            case 'index:start':
                this.handleIndexStart();
                break;

            case 'index:stop':
                this.handleIndexStop();
                break;

            case 'settings:open':
                vscode.commands.executeCommand('c-rag.openSettings');
                break;

            case 'log':
                this.logger.info(`[Webview] ${message.message}`);
                break;

            default:
                this.logger.warn('Unknown message type:', message.type);
        }
    }

    /**
     * Send initial state to the webview after it's ready
     */
    private async sendInitialState(): Promise<void> {
        const config = vscode.workspace.getConfiguration('c-rag');
        const workspacePath = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
        const status = await this.ragService.getStatus();

        this.postMessage({
            type: 'init',
            data: {
                workspacePath,
                status,
                config: {
                    mcpPort: config.get('mcp.port'),
                    indexingProfile: config.get('indexing.profile'),
                    embeddingsProvider: config.get('embeddings.provider'),
                    embeddingsModel: config.get('embeddings.model'),
                    thinkingModel: config.get('thinking.model')
                }
            }
        });
    }

    /**
     * Handle search requests from the webview
     */
    private async handleSearch(query: string): Promise<void> {
        this.logger.info(`Search requested: "${query}"`);

        try {
            const results = await this.ragService.search(query);

            this.postMessage({
                type: 'search:result',
                data: {
                    query,
                    results: results.map(r => ({
                        id: r.id,
                        content: r.content,
                        file: r.filePath,
                        score: r.score,
                        startLine: r.startLine,
                        endLine: r.endLine
                    }))
                }
            });
        } catch (error) {
            this.logger.error('Search failed:', error);
            this.postMessage({
                type: 'search:result',
                data: {
                    query,
                    results: [],
                    error: `Search failed: ${error}`
                }
            });
        }
    }

    /**
     * Handle index start request
     */
    private async handleIndexStart(): Promise<void> {
        try {
            await this.ragService.startIndexing();
            this.postMessage({ type: 'indexing:complete' });
        } catch (error) {
            this.logger.error('Indexing failed:', error);
            this.postMessage({
                type: 'indexing:error',
                data: { error: `${error}` }
            });
        }
    }

    /**
     * Handle index stop request
     */
    private handleIndexStop(): void {
        this.ragService.stopIndexing();
        this.postMessage({ type: 'indexing:complete' });
    }

    /**
     * Generate HTML content for the webview
     */
    private getHtmlContent(webview: vscode.Webview): string {
        // Get URIs for the webview resources
        const scriptUri = webview.asWebviewUri(
            vscode.Uri.joinPath(this.extensionUri, 'webview', 'dist', 'assets', 'index.js')
        );
        const styleUri = webview.asWebviewUri(
            vscode.Uri.joinPath(this.extensionUri, 'webview', 'dist', 'assets', 'index.css')
        );

        const nonce = this.getNonce();

        return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}'; font-src ${webview.cspSource}; img-src ${webview.cspSource} data:;">
    <link rel="stylesheet" href="${styleUri}">
    <title>C-RAG</title>
    <style>
        body {
            padding: 0;
            margin: 0;
            font-family: var(--vscode-font-family);
            background-color: var(--vscode-sideBar-background);
            color: var(--vscode-foreground);
        }
        #root {
            height: 100vh;
            display: flex;
            flex-direction: column;
        }
        .loading {
            display: flex;
            align-items: center;
            justify-content: center;
            height: 100%;
            flex-direction: column;
            gap: 16px;
        }
        .loading h2 {
            margin: 0;
            font-weight: 500;
        }
        .loading p {
            margin: 0;
            opacity: 0.7;
            font-size: 12px;
        }
    </style>
</head>
<body>
    <div id="root">
        <div class="loading">
            <h2>🔍 C-RAG</h2>
            <p>Loading...</p>
        </div>
    </div>
    <script nonce="${nonce}" src="${scriptUri}"></script>
    <script nonce="${nonce}">
        // Fallback if React app isn't loaded
        setTimeout(() => {
            const root = document.getElementById('root');
            if (root && root.querySelector('.loading')) {
                root.innerHTML = \`
                    <div style="padding: 16px;">
                        <h2 style="margin: 0 0 16px 0;">🔍 C-RAG</h2>
                        <p style="opacity: 0.7; font-size: 12px;">Contextual RAG</p>
                        <hr style="border: none; border-top: 1px solid var(--vscode-widget-border); margin: 16px 0;">
                        <p style="font-size: 13px;">React webview not yet built.</p>
                        <p style="font-size: 12px; opacity: 0.7;">Run: <code>cd webview && npm install && npm run build</code></p>
                    </div>
                \`;
            }
        }, 2000);
    </script>
</body>
</html>`;
    }

    /**
     * Generate a nonce for Content Security Policy
     */
    private getNonce(): string {
        let text = '';
        const possible = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
        for (let i = 0; i < 32; i++) {
            text += possible.charAt(Math.floor(Math.random() * possible.length));
        }
        return text;
    }
}
