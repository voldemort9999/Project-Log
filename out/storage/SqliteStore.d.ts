/**
 * SQLite storage backend using sql.js (pure WASM — works on all platforms).
 * Creates and manages the per-session SQLite database.
 * Periodically saves the in-memory DB to disk for durability.
 */
export declare class SqliteStore {
    private db;
    private dbPath;
    private saveInterval;
    private dirty;
    private ready;
    constructor(dbPath: string);
    /** Initialize sql.js (async — must be called before any DB operations) */
    init(): Promise<void>;
    isReady(): boolean;
    private initSchema;
    /** Write session metadata row */
    writeSession(session: {
        id: string;
        startedAt: number;
        workspacePath: string;
        vsCodeVersion: string;
        extensionVersion: string;
        os: string;
        machineId: string;
    }): void;
    /** Update session end time */
    endSession(sessionId: string, endedAt: number): void;
    /** Batch insert events within a single operation */
    insertEvents(events: Array<{
        sessionId: string;
        timestamp: number;
        eventType: string;
        payload: string;
        sequence: number;
    }>): void;
    /** Store a file content snapshot */
    storeFileSnapshot(data: {
        sessionId: string;
        timestamp: number;
        filePath: string;
        content: string;
        languageId: string;
        lineCount: number;
        charCount: number;
    }): void;
    /** Store terminal output chunk */
    storeTerminalOutput(data: {
        sessionId: string;
        timestamp: number;
        terminalName: string;
        terminalPid: number;
        content: string;
        direction: string;
    }): void;
    /** Store audio segment metadata */
    storeAudioSegment(data: {
        sessionId: string;
        startedAt: number;
        endedAt: number;
        filePath: string;
        durationMs: number;
        sampleRate: number;
        channels: number;
    }): void;
    /** Store video segment metadata */
    storeVideoSegment(data: {
        sessionId: string;
        startedAt: number;
        endedAt: number;
        filePath: string;
        fps: number;
        resolution: string;
        source: string;
    }): void;
    /** Store browser event */
    storeBrowserEvent(data: {
        sessionId: string;
        timestamp: number;
        pageUrl: string;
        eventType: string;
        payload: string;
    }): void;
    /** Get total event count for stats */
    getEventCount(sessionId: string): number;
    /** Get event count by type */
    getEventCountByType(sessionId: string, eventType: string): number;
    /** Get database file size in bytes */
    getDbSize(): number;
    /** Save the in-memory DB to disk */
    private saveToDisk;
    close(): void;
}
//# sourceMappingURL=SqliteStore.d.ts.map