import * as path from 'path';
import * as fs from 'fs';
import { logger } from '../utils/logger';

// sql.js is a pure JS/WASM SQLite — no native compilation needed
let initSqlJs: any;
try {
    initSqlJs = require('sql.js');
} catch {
    // fallback
}

/**
 * SQLite storage backend using sql.js (pure WASM — works on all platforms).
 * Creates and manages the per-session SQLite database.
 * Periodically saves the in-memory DB to disk for durability.
 */
export class SqliteStore {
    private db: any; // sql.js Database instance
    private dbPath: string;
    private saveInterval: ReturnType<typeof setInterval> | null = null;
    private dirty = false;
    private ready = false;

    constructor(dbPath: string) {
        this.dbPath = dbPath;

        // Ensure directory exists
        const dir = path.dirname(dbPath);
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
    }

    /** Initialize sql.js (async — must be called before any DB operations) */
    async init(): Promise<void> {
        try {
            const SQL = await initSqlJs();
            this.db = new SQL.Database();

            this.initSchema();

            // Save to disk every 2 seconds if dirty
            this.saveInterval = setInterval(() => {
                if (this.dirty) {
                    this.saveToDisk();
                }
            }, 2000);

            this.ready = true;
            logger.info('SqliteStore', `Database initialized (sql.js WASM): ${this.dbPath}`);
        } catch (err) {
            logger.error('SqliteStore', 'Failed to initialize sql.js', err);
            throw err;
        }
    }

    isReady(): boolean {
        return this.ready;
    }

    private initSchema(): void {
        this.db.run(`
      CREATE TABLE IF NOT EXISTS session (
        id TEXT PRIMARY KEY,
        started_at INTEGER,
        ended_at INTEGER,
        workspace_path TEXT,
        vs_code_version TEXT,
        extension_version TEXT,
        os TEXT,
        machine_id TEXT
      );

      CREATE TABLE IF NOT EXISTS events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id TEXT,
        timestamp INTEGER NOT NULL,
        event_type TEXT NOT NULL,
        payload TEXT NOT NULL,
        sequence INTEGER
      );

      CREATE TABLE IF NOT EXISTS file_snapshots (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id TEXT,
        timestamp INTEGER,
        file_path TEXT,
        content TEXT,
        language_id TEXT,
        line_count INTEGER,
        char_count INTEGER
      );

      CREATE TABLE IF NOT EXISTS terminal_output (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id TEXT,
        timestamp INTEGER,
        terminal_name TEXT,
        terminal_pid INTEGER,
        data TEXT,
        direction TEXT
      );

      CREATE TABLE IF NOT EXISTS audio_segments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id TEXT,
        started_at INTEGER,
        ended_at INTEGER,
        file_path TEXT,
        duration_ms INTEGER,
        sample_rate INTEGER,
        channels INTEGER
      );

      CREATE TABLE IF NOT EXISTS video_segments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id TEXT,
        started_at INTEGER,
        ended_at INTEGER,
        file_path TEXT,
        fps INTEGER,
        resolution TEXT,
        source TEXT
      );

      CREATE TABLE IF NOT EXISTS browser_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id TEXT,
        timestamp INTEGER,
        page_url TEXT,
        event_type TEXT,
        payload TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_events_session ON events(session_id);
      CREATE INDEX IF NOT EXISTS idx_events_type ON events(event_type);
      CREATE INDEX IF NOT EXISTS idx_events_timestamp ON events(timestamp);
      CREATE INDEX IF NOT EXISTS idx_browser_events_session ON browser_events(session_id);
      CREATE INDEX IF NOT EXISTS idx_terminal_output_session ON terminal_output(session_id);
    `);
    }

    /** Write session metadata row */
    writeSession(session: {
        id: string;
        startedAt: number;
        workspacePath: string;
        vsCodeVersion: string;
        extensionVersion: string;
        os: string;
        machineId: string;
    }): void {
        if (!this.ready) { return; }
        this.db.run(
            `INSERT INTO session (id, started_at, workspace_path, vs_code_version, extension_version, os, machine_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [session.id, session.startedAt, session.workspacePath, session.vsCodeVersion, session.extensionVersion, session.os, session.machineId]
        );
        this.dirty = true;
    }

    /** Update session end time */
    endSession(sessionId: string, endedAt: number): void {
        if (!this.ready) { return; }
        this.db.run(`UPDATE session SET ended_at = ? WHERE id = ?`, [endedAt, sessionId]);
        this.dirty = true;
    }

    /** Batch insert events within a single operation */
    insertEvents(events: Array<{
        sessionId: string;
        timestamp: number;
        eventType: string;
        payload: string;
        sequence: number;
    }>): void {
        if (!this.ready) { return; }
        for (const e of events) {
            this.db.run(
                `INSERT INTO events (session_id, timestamp, event_type, payload, sequence) VALUES (?, ?, ?, ?, ?)`,
                [e.sessionId, e.timestamp, e.eventType, e.payload, e.sequence]
            );
        }
        this.dirty = true;
    }

    /** Store a file content snapshot */
    storeFileSnapshot(data: {
        sessionId: string;
        timestamp: number;
        filePath: string;
        content: string;
        languageId: string;
        lineCount: number;
        charCount: number;
    }): void {
        if (!this.ready) { return; }
        this.db.run(
            `INSERT INTO file_snapshots (session_id, timestamp, file_path, content, language_id, line_count, char_count) VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [data.sessionId, data.timestamp, data.filePath, data.content, data.languageId, data.lineCount, data.charCount]
        );
        this.dirty = true;
    }

    /** Store terminal output chunk */
    storeTerminalOutput(data: {
        sessionId: string;
        timestamp: number;
        terminalName: string;
        terminalPid: number;
        content: string;
        direction: string;
    }): void {
        if (!this.ready) { return; }
        this.db.run(
            `INSERT INTO terminal_output (session_id, timestamp, terminal_name, terminal_pid, data, direction) VALUES (?, ?, ?, ?, ?, ?)`,
            [data.sessionId, data.timestamp, data.terminalName, data.terminalPid, data.content, data.direction]
        );
        this.dirty = true;
    }

    /** Store audio segment metadata */
    storeAudioSegment(data: {
        sessionId: string;
        startedAt: number;
        endedAt: number;
        filePath: string;
        durationMs: number;
        sampleRate: number;
        channels: number;
    }): void {
        if (!this.ready) { return; }
        this.db.run(
            `INSERT INTO audio_segments (session_id, started_at, ended_at, file_path, duration_ms, sample_rate, channels) VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [data.sessionId, data.startedAt, data.endedAt, data.filePath, data.durationMs, data.sampleRate, data.channels]
        );
        this.dirty = true;
    }

    /** Store video segment metadata */
    storeVideoSegment(data: {
        sessionId: string;
        startedAt: number;
        endedAt: number;
        filePath: string;
        fps: number;
        resolution: string;
        source: string;
    }): void {
        if (!this.ready) { return; }
        this.db.run(
            `INSERT INTO video_segments (session_id, started_at, ended_at, file_path, fps, resolution, source) VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [data.sessionId, data.startedAt, data.endedAt, data.filePath, data.fps, data.resolution, data.source]
        );
        this.dirty = true;
    }

    /** Store browser event */
    storeBrowserEvent(data: {
        sessionId: string;
        timestamp: number;
        pageUrl: string;
        eventType: string;
        payload: string;
    }): void {
        if (!this.ready) { return; }
        this.db.run(
            `INSERT INTO browser_events (session_id, timestamp, page_url, event_type, payload) VALUES (?, ?, ?, ?, ?)`,
            [data.sessionId, data.timestamp, data.pageUrl, data.eventType, data.payload]
        );
        this.dirty = true;
    }

    /** Get total event count for stats */
    getEventCount(sessionId: string): number {
        if (!this.ready) { return 0; }
        const result = this.db.exec('SELECT COUNT(*) as count FROM events WHERE session_id = ?', [sessionId]);
        return result.length > 0 && result[0].values.length > 0 ? result[0].values[0][0] as number : 0;
    }

    /** Get event count by type */
    getEventCountByType(sessionId: string, eventType: string): number {
        if (!this.ready) { return 0; }
        const result = this.db.exec('SELECT COUNT(*) as count FROM events WHERE session_id = ? AND event_type = ?', [sessionId, eventType]);
        return result.length > 0 && result[0].values.length > 0 ? result[0].values[0][0] as number : 0;
    }

    /** Get database file size in bytes */
    getDbSize(): number {
        try {
            if (fs.existsSync(this.dbPath)) {
                return fs.statSync(this.dbPath).size;
            }
            // If not yet saved, estimate from in-memory data
            if (this.ready) {
                const data = this.db.export();
                return data.length;
            }
            return 0;
        } catch {
            return 0;
        }
    }

    /** Save the in-memory DB to disk */
    private saveToDisk(): void {
        if (!this.ready) { return; }
        try {
            const data = this.db.export();
            const buffer = Buffer.from(data);
            fs.writeFileSync(this.dbPath, buffer);
            this.dirty = false;
        } catch (err) {
            logger.error('SqliteStore', 'Error saving DB to disk', err);
        }
    }

    close(): void {
        try {
            if (this.saveInterval) {
                clearInterval(this.saveInterval);
                this.saveInterval = null;
            }
            // Final save
            if (this.ready) {
                this.saveToDisk();
                this.db.close();
                this.ready = false;
            }
            logger.info('SqliteStore', 'Database closed and saved');
        } catch (err) {
            logger.error('SqliteStore', 'Error closing database', err);
        }
    }
}
