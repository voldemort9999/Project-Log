import { StorageManager } from '../storage/StorageManager';
/**
 * Records Git state changes: branch, ahead/behind, working tree, staged files.
 * Uses VS Code's built-in Git extension API.
 * Polls every 10 seconds + reacts to state changes.
 */
export declare class GitRecorder {
    private disposables;
    private storage;
    private pollInterval;
    private lastBranch;
    constructor(storage: StorageManager);
    start(): void;
    private recordGitState;
    stop(): void;
    dispose(): void;
}
//# sourceMappingURL=GitRecorder.d.ts.map