import * as vscode from 'vscode';

/**
 * Centralized logger for DevRecorder.
 * Outputs to a VS Code OutputChannel and optionally to the console.
 */
class Logger {
    private outputChannel: vscode.OutputChannel;
    private static instance: Logger;

    private constructor() {
        this.outputChannel = vscode.window.createOutputChannel('DevRecorder');
    }

    static getInstance(): Logger {
        if (!Logger.instance) {
            Logger.instance = new Logger();
        }
        return Logger.instance;
    }

    info(source: string, message: string): void {
        const line = `[${this.timestamp()}] [INFO] [${source}] ${message}`;
        this.outputChannel.appendLine(line);
    }

    warn(source: string, message: string): void {
        const line = `[${this.timestamp()}] [WARN] [${source}] ${message}`;
        this.outputChannel.appendLine(line);
    }

    error(source: string, message: string, err?: unknown): void {
        const errMsg = err instanceof Error ? err.message : String(err ?? '');
        const line = `[${this.timestamp()}] [ERROR] [${source}] ${message}${errMsg ? ' — ' + errMsg : ''}`;
        this.outputChannel.appendLine(line);
    }

    debug(source: string, message: string): void {
        const line = `[${this.timestamp()}] [DEBUG] [${source}] ${message}`;
        this.outputChannel.appendLine(line);
    }

    show(): void {
        this.outputChannel.show(true);
    }

    private timestamp(): string {
        return new Date().toISOString();
    }

    dispose(): void {
        this.outputChannel.dispose();
    }
}

export const logger = Logger.getInstance();
