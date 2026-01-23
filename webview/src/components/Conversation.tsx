import { FC } from 'react';
import type { Message } from '../types';
import './Conversation.css';

interface ConversationProps {
    messages: Message[];
    isLoading: boolean;
}

export const Conversation: FC<ConversationProps> = ({ messages, isLoading }) => {
    if (messages.length === 0 && !isLoading) {
        return (
            <div className="conversation empty">
                <div className="empty-state">
                    <span className="icon">🔍</span>
                    <h3>C-RAG</h3>
                    <p>Ask questions about your codebase</p>
                    <p className="hint">Try: "How does the authentication work?"</p>
                </div>
            </div>
        );
    }

    return (
        <div className="conversation">
            {messages.map((message) => (
                <div key={message.id} className={`message ${message.role}`}>
                    <div className="message-header">
                        <span className="role">{message.role === 'user' ? 'You' : 'C-RAG'}</span>
                        <span className="time">
                            {message.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                    </div>
                    <div className="message-content">
                        {message.content}
                    </div>
                    {message.sources && message.sources.length > 0 && (
                        <div className="sources">
                            <span className="sources-label">Sources:</span>
                            {message.sources.map((source) => (
                                <span key={source.id} className="source-tag">
                                    {source.file}
                                </span>
                            ))}
                        </div>
                    )}
                </div>
            ))}

            {isLoading && (
                <div className="message assistant loading">
                    <div className="message-header">
                        <span className="role">C-RAG</span>
                    </div>
                    <div className="message-content">
                        <span className="typing-indicator">
                            <span></span>
                            <span></span>
                            <span></span>
                        </span>
                    </div>
                </div>
            )}
        </div>
    );
};
