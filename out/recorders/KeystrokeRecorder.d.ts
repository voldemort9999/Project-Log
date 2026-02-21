import { StorageManager } from '../storage/StorageManager';
/**
 * Records all text document changes — keystrokes, pastes, undo/redo.
 * Uses onDidChangeTextDocument to capture every content change.
 */
export declare class KeystrokeRecorder {
    private disposable;
    private storage;
    constructor(storage: StorageManager);
    start(): void;
    stop(): void;
    dispose(): void;
}
//# sourceMappingURL=KeystrokeRecorder.d.ts.map