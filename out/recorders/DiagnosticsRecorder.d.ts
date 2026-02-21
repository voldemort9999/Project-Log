import { StorageManager } from '../storage/StorageManager';
/**
 * Records diagnostics changes — errors, warnings, hints from all language servers/linters.
 */
export declare class DiagnosticsRecorder {
    private disposable;
    private storage;
    constructor(storage: StorageManager);
    start(): void;
    stop(): void;
    dispose(): void;
}
//# sourceMappingURL=DiagnosticsRecorder.d.ts.map