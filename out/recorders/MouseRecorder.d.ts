import { StorageManager } from '../storage/StorageManager';
/**
 * Records cursor movements, selections, scroll positions, and editor switches.
 * VS Code does NOT expose raw pixel mouse coordinates — cursor/selection serve as proxy.
 * Throttled to max 10 events per second to avoid DB bloat.
 */
export declare class MouseRecorder {
    private disposables;
    private storage;
    private lastCursorEvent;
    private lastScrollEvent;
    private readonly THROTTLE_MS;
    constructor(storage: StorageManager);
    start(): void;
    stop(): void;
    dispose(): void;
}
//# sourceMappingURL=MouseRecorder.d.ts.map