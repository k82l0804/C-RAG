import { FC } from 'react';
import './ModelSelector.css';

interface ModelSelectorProps {
    thinkingModel: string;
    embeddingsModel: string;
    onThinkingModelChange: (model: string) => void;
    onEmbeddingsModelChange: (model: string) => void;
}

const THINKING_MODELS = [
    'gpt-oss-120b',
    'gpt-4',
    'claude-3.5-sonnet',
    'mistral-nemo'
];

const EMBEDDINGS_MODELS = [
    'all-MiniLM-L6-v2',
    'Built-in CPU',
    'voyage-code-3',
    'text-embedding-3-large',
    'ollama'
];

export const ModelSelector: FC<ModelSelectorProps> = ({
    thinkingModel,
    embeddingsModel,
    onThinkingModelChange,
    onEmbeddingsModelChange
}) => {
    return (
        <div className="model-selector">
            <div className="selector-row">
                <label htmlFor="thinking-model">Thinking:</label>
                <select
                    id="thinking-model"
                    value={thinkingModel}
                    onChange={(e) => onThinkingModelChange(e.target.value)}
                >
                    {THINKING_MODELS.map(model => (
                        <option key={model} value={model}>{model}</option>
                    ))}
                </select>
            </div>

            <div className="selector-row">
                <label htmlFor="embeddings-model">Embeddings:</label>
                <select
                    id="embeddings-model"
                    value={embeddingsModel}
                    onChange={(e) => onEmbeddingsModelChange(e.target.value)}
                >
                    {EMBEDDINGS_MODELS.map(model => (
                        <option key={model} value={model}>{model}</option>
                    ))}
                </select>
            </div>
        </div>
    );
};
