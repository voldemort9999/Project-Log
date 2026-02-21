export interface SessionInfo {
    id: string;
    startedAt: number;
    sessionDir: string;
    dbPath: string;
    jsonlPath: string;
}
export interface RecordingStats {
    totalEvents: number;
    keystrokes: number;
    mouseEvents: number;
    fileChanges: number;
    terminalLines: number;
    dbSizeBytes: number;
    durationMs: number;
}
/**
 * Central data storage handler.
 * Buffers events and batch-writes to SQLite every 500ms.
 * Also streams to JSONL for human-readable backup.
 */
export declare class StorageManager {
    private sqliteStore;
    private jsonStore;
    private session;
    private queue;
    private sequence;
    private flushInterval;
    private stats;
    /** Start a new recording session — creates dirs, DB, JSONL */
    startSession(outputFolder: string): Promise<SessionInfo>;
    /** Queue an event for storage */
    store(eventType: string, payload: object): void;
    /** Store a file content snapshot (direct write, not queued) */
    storeFileSnapshot(data: {
        filePath: string;
        content: string;
        languageId: string;
        lineCount: number;
        charCount: number;
    }): void;
    /** Store terminal output (direct write) */
    storeTerminalOutput(data: {
        terminalName: string;
        terminalPid: number;
        content: string;
        direction: string;
    }): void;
    /** Store audio segment metadata */
    storeAudioSegment(data: {
        startedAt: number;
        endedAt: number;
        filePath: string;
        durationMs: number;
        sampleRate: number;
        channels: number;
    }): void;
    /** Store video segment metadata */
    storeVideoSegment(data: {
        startedAt: number;
        endedAt: number;
        filePath: string;
        fps: number;
        resolution: string;
        source: string;
    }): void;
    /** Store a browser event from the proxy */
    storeBrowserEvent(data: {
        timestamp: number;
        pageUrl: string;
        eventType: string;
        payload: object;
    }): void;
    /** Get current session info */
    getSession(): SessionInfo | null;
    /** Get live stats */
    getStats(): RecordingStats;
    /** Flush queued events to SQLite */
    private flush;
    /** Stop the session and finalize all storage */
    stopSession(): Promise<void>;
    private updateStatsByType;
    private emptyStats;
}
//# sourceMappingURL=StorageManager.d.ts.map