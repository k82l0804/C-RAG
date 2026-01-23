import { useState, useEffect, useCallback } from 'react';
import { Conversation } from './components/Conversation';
import { MessageInput } from './components/MessageInput';
import { IndexControls } from './components/IndexControls';
import { ModelSelector } from './components/ModelSelector';
import { ProgressBar } from './components/ProgressBar';
import { Toolbar } from './components/Toolbar';
import { useVSCodeApi } from './hooks/useVSCodeApi';
import type { Message, AppState, VSCodeMessage } from './types';
import './App.css';

function App() {
    const vscode = useVSCodeApi();

    const [state, setState] = useState<AppState>({
        messages: [],
        isLoading: false,
        indexingProgress: null,
        config: {
            thinkingModel: 'gpt-oss-120b',
            embeddingsModel: 'all-MiniLM-L6-v2',
            indexingProfile: 'FAST'
        },
        workspacePath: null
    });

    // Handle messages from the extension
    useEffect(() => {
        const handleMessage = (event: MessageEvent<VSCodeMessage>) => {
            const message = event.data;

            switch (message.type) {
                case 'init':
                    setState(prev => ({
                        ...prev,
                        workspacePath: message.data.workspacePath,
                        config: {
                            thinkingModel: message.data.config.thinkingModel || prev.config.thinkingModel,
                            embeddingsModel: message.data.config.embeddingsModel || prev.config.embeddingsModel,
                            indexingProfile: message.data.config.indexingProfile || prev.config.indexingProfile
                        }
                    }));
                    break;

                case 'search:result':
                    const assistantMessage: Message = {
                        id: Date.now().toString(),
                        role: 'assistant',
                        content: message.data.message || formatSearchResults(message.data.results),
                        timestamp: new Date(),
                        sources: message.data.results
                    };
                    setState(prev => ({
                        ...prev,
                        messages: [...prev.messages, assistantMessage],
                        isLoading: false
                    }));
                    break;

                case 'indexing:progress':
                    setState(prev => ({
                        ...prev,
                        indexingProgress: message.data
                    }));
                    break;

                case 'indexing:complete':
                    setState(prev => ({
                        ...prev,
                        indexingProgress: null
                    }));
                    break;
            }
        };

        window.addEventListener('message', handleMessage);

        // Notify extension that webview is ready
        vscode.postMessage({ type: 'ready' });

        return () => window.removeEventListener('message', handleMessage);
    }, [vscode]);

    const handleSendMessage = useCallback((content: string) => {
        const userMessage: Message = {
            id: Date.now().toString(),
            role: 'user',
            content,
            timestamp: new Date()
        };

        setState(prev => ({
            ...prev,
            messages: [...prev.messages, userMessage],
            isLoading: true
        }));

        vscode.postMessage({ type: 'search', query: content });
    }, [vscode]);

    const handleIndexStart = useCallback(() => {
        vscode.postMessage({ type: 'index:start' });
    }, [vscode]);

    const handleIndexStop = useCallback(() => {
        vscode.postMessage({ type: 'index:stop' });
    }, [vscode]);

    const handleOpenSettings = useCallback(() => {
        vscode.postMessage({ type: 'settings:open' });
    }, [vscode]);

    const handleModelChange = useCallback((type: 'thinking' | 'embeddings', model: string) => {
        setState(prev => ({
            ...prev,
            config: {
                ...prev.config,
                [type === 'thinking' ? 'thinkingModel' : 'embeddingsModel']: model
            }
        }));
        // TODO: Persist to VS Code settings
    }, []);

    return (
        <div className="app">
            <Toolbar onSettingsClick={handleOpenSettings} />

            <div className="main-content">
                <Conversation
                    messages={state.messages}
                    isLoading={state.isLoading}
                />
            </div>

            {state.indexingProgress && (
                <ProgressBar progress={state.indexingProgress} />
            )}

            <div className="controls">
                <IndexControls
                    onUpdate={handleIndexStart}
                    onNew={handleIndexStart}
                    onCancel={handleIndexStop}
                    isIndexing={state.indexingProgress !== null}
                />

                <ModelSelector
                    thinkingModel={state.config.thinkingModel}
                    embeddingsModel={state.config.embeddingsModel}
                    onThinkingModelChange={(model) => handleModelChange('thinking', model)}
                    onEmbeddingsModelChange={(model) => handleModelChange('embeddings', model)}
                />
            </div>

            <MessageInput
                onSend={handleSendMessage}
                disabled={state.isLoading}
                placeholder="Ask about your codebase..."
            />
        </div>
    );
}

function formatSearchResults(results: any[]): string {
    if (!results || results.length === 0) {
        return 'No relevant results found.';
    }

    return `Found ${results.length} relevant result(s):\n\n` +
        results.map((r, i) => `${i + 1}. **${r.file}** (score: ${(r.score * 100).toFixed(0)}%)\n\`\`\`\n${r.content}\n\`\`\``).join('\n\n');
}

export default App;
