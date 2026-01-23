import { FC } from 'react';
import type { IndexingProgress } from '../types';
import './ProgressBar.css';

interface ProgressBarProps {
    progress: IndexingProgress;
}

export const ProgressBar: FC<ProgressBarProps> = ({ progress }) => {
    const percentage = Math.round((progress.current / progress.total) * 100);

    const phaseLabels: Record<string, string> = {
        scanning: 'Scanning files...',
        chunking: 'Chunking code...',
        embedding: 'Generating embeddings...',
        indexing: 'Indexing vectors...'
    };

    return (
        <div className="progress-container">
            <div className="progress-header">
                <span className="progress-label">{phaseLabels[progress.phase] || 'Processing...'}</span>
                <span className="progress-percentage">{percentage}%</span>
            </div>
            <div className="progress-bar">
                <div
                    className="progress-fill"
                    style={{ width: `${percentage}%` }}
                />
            </div>
            {progress.currentFile && (
                <div className="progress-file" title={progress.currentFile}>
                    {progress.currentFile.split('/').pop()}
                </div>
            )}
        </div>
    );
};
