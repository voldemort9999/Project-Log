/**
 * Centralized logger for DevRecorder.
 * Outputs to a VS Code OutputChannel and optionally to the console.
 */
declare class Logger {
    private outputChannel;
    private static instance;
    private constructor();
    static getInstance(): Logger;
    info(source: string, message: string): void;
    warn(source: string, message: string): void;
    error(source: string, message: string, err?: unknown): void;
    debug(source: string, message: string): void;
    show(): void;
    private timestamp;
    dispose(): void;
}
export declare const logger: Logger;
export {};
//# sourceMappingURL=logger.d.ts.map