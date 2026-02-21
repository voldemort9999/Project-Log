import { StorageManager } from '../storage/StorageManager';
/**
 * Records clipboard paste events.
 * Detects pastes by monitoring large single-block text insertions in onDidChangeTextDocument.
 * Also reads clipboard content via vscode.env.clipboard.readText() for verification.
 */
export declare class ClipboardRecorder {
    private disposable;
    private storage;
    private lastClipboardContent;
    constructor(storage: StorageManager);
    start(): void;
    stop(): void;
    dispose(): void;
}
//# sourceMappingURL=ClipboardRecorder.d.ts.map