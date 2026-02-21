import * as path from 'path';
import * as fs from 'fs';
import * as os from 'os';
import * as vscode from 'vscode';
import { v4 as uuidv4 } from 'uuid';
import { SqliteStore } from './SqliteStore';
import { JsonStore } from './JsonStore';
import { logger } from '../utils/logger';
import { formatSessionTimestamp } from '../utils/timestampUtils';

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

interface QueuedEvent {
    sessionId: string;
    timestamp: number;
    eventType: string;
    payload: string;
    sequence: number;
}

/**
 * Central data storage handler.
 * Buffers events and batch-writes to SQLite every 500ms.
 * Also streams to JSONL for human-readable backup.
 */
export class StorageManager {
    private sqliteStore: SqliteStore | null = null;
    private jsonStore: JsonStore | null = null;
    private session: SessionInfo | null = null;
    private queue: QueuedEvent[] = [];
    private sequence = 0;
    private flushInterval: ReturnType<typeof setInterval> | null = null;
    private stats: RecordingStats = this.emptyStats();

    /** Start a new recording session — creates dirs, DB, JSONL */
    async startSession(outputFolder: string): Promise<SessionInfo> {
        const sessionId = uuidv4();
        const timestamp = formatSessionTimestamp();
        const sessionDirName = `session_${timestamp}`;
        const sessionDir = path.join(outputFolder, sessionDirName);

        // Create directories
        fs.mkdirSync(sessionDir, { recursive: true });
        fs.mkdirSync(path.join(sessionDir, 'audio'), { recursive: true });
        fs.mkdirSync(path.join(sessionDir, 'video'), { recursive: true });

        const dbPath = path.join(sessionDir, `session_${timestamp}.db`);
        const jsonlPath = path.join(sessionDir, `session_${timestamp}_events.jsonl`);

        // Initialize stores
        this.sqliteStore = new SqliteStore(dbPath);
        await this.sqliteStore.init(); // sql.js requires async WASM init
        this.jsonStore = new JsonStore(jsonlPath);

        // Write session metadata
        const workspaceFolders = vscode.workspace.workspaceFolders;
        this.sqliteStore.writeSession({
            id: sessionId,
            startedAt: Date.now(),
            workspacePath: workspaceFolders?.[0]?.uri.fsPath ?? '',
            vsCodeVersion: vscode.version,
            extensionVersion: '0.1.0',
            os: `${os.platform()} ${os.release()}`,
            machineId: vscode.env.machineId,
        });

        this.session = { id: sessionId, startedAt: Date.now(), sessionDir, dbPath, jsonlPath };
        this.sequence = 0;
        this.stats = this.emptyStats();

        // Start flush timer — batch write to DB every 500ms
        this.flushInterval = setInterval(() => this.flush(), 500);

        logger.info('StorageManager', `Session started: ${sessionId} → ${sessionDir}`);
        return this.session;
    }

    /** Queue an event for storage */
    store(eventType: string, payload: object): void {
        if (!this.session) { return; }

        const timestamp = Date.now();
        const payloadStr = JSON.stringify(payload);

        this.queue.push({
            sessionId: this.session.id,
            timestamp,
            eventType,
            payload: payloadStr,
            sequence: this.sequence++,
        });

        // Also write to JSONL immediately (streaming)
        this.jsonStore?.writeEvent(timestamp, eventType, payload);

        // Update stats
        this.stats.totalEvents++;
        this.updateStatsByType(eventType);
    }

    /** Store a file content snapshot (direct write, not queued) */
    storeFileSnapshot(data: {
        filePath: string;
        content: string;
        languageId: string;
        lineCount: number;
        charCount: number;
    }): void {
        if (!this.session || !this.sqliteStore) { return; }
        try {
            this.sqliteStore.storeFileSnapshot({
                sessionId: this.session.id,
                timestamp: Date.now(),
                ...data,
            });
        } catch (err) {
            logger.error('StorageManager', 'Failed to store file snapshot', err);
        }
    }

    /** Store terminal output (direct write) */
    storeTerminalOutput(data: {
        terminalName: string;
        terminalPid: number;
        content: string;
        direction: string;
    }): void {
        if (!this.session || !this.sqliteStore) { return; }
        try {
            this.sqliteStore.storeTerminalOutput({
                sessionId: this.session.id,
                timestamp: Date.now(),
                ...data,
            });
            this.stats.terminalLines++;
        } catch (err) {
            logger.error('StorageManager', 'Failed to store terminal output', err);
        }
    }

    /** Store audio segment metadata */
    storeAudioSegment(data: {
        startedAt: number;
        endedAt: number;
        filePath: string;
        durationMs: number;
        sampleRate: number;
        channels: number;
    }): void {
        if (!this.session || !this.sqliteStore) { return; }
        try {
            this.sqliteStore.storeAudioSegment({ sessionId: this.session.id, ...data });
        } catch (err) {
            logger.error('StorageManager', 'Failed to store audio segment', err);
        }
    }

    /** Store video segment metadata */
    storeVideoSegment(data: {
        startedAt: number;
        endedAt: number;
        filePath: string;
        fps: number;
        resolution: string;
        source: string;
    }): void {
        if (!this.session || !this.sqliteStore) { return; }
        try {
            this.sqliteStore.storeVideoSegment({ sessionId: this.session.id, ...data });
        } catch (err) {
            logger.error('StorageManager', 'Failed to store video segment', err);
        }
    }

    /** Store a browser event from the proxy */
    storeBrowserEvent(data: {
        timestamp: number;
        pageUrl: string;
        eventType: string;
        payload: object;
    }): void {
        if (!this.session || !this.sqliteStore) { return; }
        try {
            this.sqliteStore.storeBrowserEvent({
                sessionId: this.session.id,
                timestamp: data.timestamp,
                pageUrl: data.pageUrl,
                eventType: data.eventType,
                payload: JSON.stringify(data.payload),
            });
        } catch (err) {
            logger.error('StorageManager', 'Failed to store browser event', err);
        }
    }

    /** Get current session info */
    getSession(): SessionInfo | null {
        return this.session;
    }

    /** Get live stats */
    getStats(): RecordingStats {
        if (this.session) {
            this.stats.durationMs = Date.now() - this.session.startedAt;
            this.stats.dbSizeBytes = this.sqliteStore?.getDbSize() ?? 0;
        }
        return { ...this.stats };
    }

    /** Flush queued events to SQLite */
    private flush(): void {
        if (this.queue.length === 0 || !this.sqliteStore) { return; }
        const batch = this.queue.splice(0);
        try {
            this.sqliteStore.insertEvents(batch);
        } catch (err) {
            logger.error('StorageManager', `Failed to flush ${batch.length} events`, err);
            // Re-queue failed events
            this.queue.unshift(...batch);
        }
    }

    /** Stop the session and finalize all storage */
    async stopSession(): Promise<void> {
        if (!this.session) { return; }

        // Stop flush timer
        if (this.flushInterval) {
            clearInterval(this.flushInterval);
            this.flushInterval = null;
        }

        // Final flush
        this.flush();

        // Update session end time
        try {
            this.sqliteStore?.endSession(this.session.id, Date.now());
        } catch (err) {
            logger.error('StorageManager', 'Failed to end session in DB', err);
        }

        // Close stores
        this.sqliteStore?.close();
        this.sqliteStore = null;

        await this.jsonStore?.close();
        this.jsonStore = null;

        logger.info('StorageManager', `Session stopped: ${this.session.id}. Total events: ${this.stats.totalEvents}`);
        this.session = null;
    }

    private updateStatsByType(eventType: string): void {
        switch (eventType) {
            case 'keystroke':
                this.stats.keystrokes++;
                break;
            case 'cursor_move':
            case 'selection_change':
            case 'scroll':
                this.stats.mouseEvents++;
                break;
            case 'file_save':
            case 'file_created':
            case 'file_deleted':
            case 'file_renamed':
            case 'file_open':
            case 'file_close':
                this.stats.fileChanges++;
                break;
            case 'terminal_output':
            case 'terminal_input':
                this.stats.terminalLines++;
                break;
        }
    }

    private emptyStats(): RecordingStats {
        return {
            totalEvents: 0,
            keystrokes: 0,
            mouseEvents: 0,
            fileChanges: 0,
            terminalLines: 0,
            dbSizeBytes: 0,
            durationMs: 0,
        };
    }
}
