import { StorageManager } from '../storage/StorageManager';
/**
 * Records the active editor state: active file, language, view column.
 * Polls every 5 seconds for periodic state as well as reacting to events.
 */
export declare class EditorStateRecorder {
    private disposables;
    private storage;
    private pollInterval;
    constructor(storage: StorageManager);
    start(): void;
    stop(): void;
    dispose(): void;
}
//# sourceMappingURL=EditorStateRecorder.d.ts.map