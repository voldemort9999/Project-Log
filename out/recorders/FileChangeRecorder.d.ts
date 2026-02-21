import { StorageManager } from '../storage/StorageManager';
/**
 * Records file lifecycle events: save (with snapshot), create, delete, rename, open, close.
 * File saves include a full content snapshot stored in the file_snapshots table.
 */
export declare class FileChangeRecorder {
    private disposables;
    private storage;
    constructor(storage: StorageManager);
    start(): void;
    stop(): void;
    dispose(): void;
}
//# sourceMappingURL=FileChangeRecorder.d.ts.map