/**
 * Logger utility for C-RAG extension
 * 
 * Provides structured logging to VS Code Output channel
 */
import * as vscode from 'vscode';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export class Logger {
    private static instance: Logger;
    private outputChannel: vscode.OutputChannel;
    private logLevel: LogLevel = 'info';

    private readonly levelPriority: Record<LogLevel, number> = {
        debug: 0,
        info: 1,
        warn: 2,
        error: 3
    };

    private constructor() {
        this.outputChannel = vscode.window.createOutputChannel('C-RAG', { log: true });
        this.updateLogLevel();

        // Watch for configuration changes
        vscode.workspace.onDidChangeConfiguration((e) => {
            if (e.affectsConfiguration('c-rag.logging.level')) {
                this.updateLogLevel();
            }
        });
    }

    public static getInstance(): Logger {
        if (!Logger.instance) {
            Logger.instance = new Logger();
        }
        return Logger.instance;
    }

    private updateLogLevel(): void {
        const config = vscode.workspace.getConfiguration('c-rag');
        this.logLevel = config.get<LogLevel>('logging.level', 'info');
    }

    private shouldLog(level: LogLevel): boolean {
        return this.levelPriority[level] >= this.levelPriority[this.logLevel];
    }

    private formatMessage(level: LogLevel, message: string, ...args: any[]): string {
        const timestamp = new Date().toISOString();
        const levelStr = level.toUpperCase().padEnd(5);

        // Properly serialize args, handling Error objects specially
        const serializedArgs = args.map(arg => {
            if (arg instanceof Error) {
                return { message: arg.message, stack: arg.stack, name: arg.name };
            }
            return arg;
        });

        const formattedArgs = serializedArgs.length > 0 ? ' ' + JSON.stringify(serializedArgs) : '';
        return `[${timestamp}] [${levelStr}] ${message}${formattedArgs}`;
    }

    public debug(message: string, ...args: any[]): void {
        if (this.shouldLog('debug')) {
            this.outputChannel.appendLine(this.formatMessage('debug', message, ...args));
        }
    }

    public info(message: string, ...args: any[]): void {
        if (this.shouldLog('info')) {
            this.outputChannel.appendLine(this.formatMessage('info', message, ...args));
        }
    }

    public warn(message: string, ...args: any[]): void {
        if (this.shouldLog('warn')) {
            this.outputChannel.appendLine(this.formatMessage('warn', message, ...args));
        }
    }

    public error(message: string, ...args: any[]): void {
        if (this.shouldLog('error')) {
            this.outputChannel.appendLine(this.formatMessage('error', message, ...args));
        }
    }

    public show(): void {
        this.outputChannel.show();
    }

    public dispose(): void {
        this.outputChannel.dispose();
    }
}
