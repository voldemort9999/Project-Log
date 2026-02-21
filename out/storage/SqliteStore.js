"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.SqliteStore = void 0;
const path = __importStar(require("path"));
const fs = __importStar(require("fs"));
const logger_1 = require("../utils/logger");
// sql.js is a pure JS/WASM SQLite — no native compilation needed
let initSqlJs;
try {
    initSqlJs = require('sql.js');
}
catch {
    // fallback
}
/**
 * SQLite storage backend using sql.js (pure WASM — works on all platforms).
 * Creates and manages the per-session SQLite database.
 * Periodically saves the in-memory DB to disk for durability.
 */
class SqliteStore {
    constructor(dbPath) {
        this.saveInterval = null;
        this.dirty = false;
        this.ready = false;
        this.dbPath = dbPath;
        // Ensure directory exists
        const dir = path.dirname(dbPath);
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
    }
    /** Initialize sql.js (async — must be called before any DB operations) */
    async init() {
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
            logger_1.logger.info('SqliteStore', `Database initialized (sql.js WASM): ${this.dbPath}`);
        }
        catch (err) {
            logger_1.logger.error('SqliteStore', 'Failed to initialize sql.js', err);
            throw err;
        }
    }
    isReady() {
        return this.ready;
    }
    initSchema() {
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
    writeSession(session) {
        if (!this.ready) {
            return;
        }
        this.db.run(`INSERT INTO session (id, started_at, workspace_path, vs_code_version, extension_version, os, machine_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`, [session.id, session.startedAt, session.workspacePath, session.vsCodeVersion, session.extensionVersion, session.os, session.machineId]);
        this.dirty = true;
    }
    /** Update session end time */
    endSession(sessionId, endedAt) {
        if (!this.ready) {
            return;
        }
        this.db.run(`UPDATE session SET ended_at = ? WHERE id = ?`, [endedAt, sessionId]);
        this.dirty = true;
    }
    /** Batch insert events within a single operation */
    insertEvents(events) {
        if (!this.ready) {
            return;
        }
        for (const e of events) {
            this.db.run(`INSERT INTO events (session_id, timestamp, event_type, payload, sequence) VALUES (?, ?, ?, ?, ?)`, [e.sessionId, e.timestamp, e.eventType, e.payload, e.sequence]);
        }
        this.dirty = true;
    }
    /** Store a file content snapshot */
    storeFileSnapshot(data) {
        if (!this.ready) {
            return;
        }
        this.db.run(`INSERT INTO file_snapshots (session_id, timestamp, file_path, content, language_id, line_count, char_count) VALUES (?, ?, ?, ?, ?, ?, ?)`, [data.sessionId, data.timestamp, data.filePath, data.content, data.languageId, data.lineCount, data.charCount]);
        this.dirty = true;
    }
    /** Store terminal output chunk */
    storeTerminalOutput(data) {
        if (!this.ready) {
            return;
        }
        this.db.run(`INSERT INTO terminal_output (session_id, timestamp, terminal_name, terminal_pid, data, direction) VALUES (?, ?, ?, ?, ?, ?)`, [data.sessionId, data.timestamp, data.terminalName, data.terminalPid, data.content, data.direction]);
        this.dirty = true;
    }
    /** Store audio segment metadata */
    storeAudioSegment(data) {
        if (!this.ready) {
            return;
        }
        this.db.run(`INSERT INTO audio_segments (session_id, started_at, ended_at, file_path, duration_ms, sample_rate, channels) VALUES (?, ?, ?, ?, ?, ?, ?)`, [data.sessionId, data.startedAt, data.endedAt, data.filePath, data.durationMs, data.sampleRate, data.channels]);
        this.dirty = true;
    }
    /** Store video segment metadata */
    storeVideoSegment(data) {
        if (!this.ready) {
            return;
        }
        this.db.run(`INSERT INTO video_segments (session_id, started_at, ended_at, file_path, fps, resolution, source) VALUES (?, ?, ?, ?, ?, ?, ?)`, [data.sessionId, data.startedAt, data.endedAt, data.filePath, data.fps, data.resolution, data.source]);
        this.dirty = true;
    }
    /** Store browser event */
    storeBrowserEvent(data) {
        if (!this.ready) {
            return;
        }
        this.db.run(`INSERT INTO browser_events (session_id, timestamp, page_url, event_type, payload) VALUES (?, ?, ?, ?, ?)`, [data.sessionId, data.timestamp, data.pageUrl, data.eventType, data.payload]);
        this.dirty = true;
    }
    /** Get total event count for stats */
    getEventCount(sessionId) {
        if (!this.ready) {
            return 0;
        }
        const result = this.db.exec('SELECT COUNT(*) as count FROM events WHERE session_id = ?', [sessionId]);
        return result.length > 0 && result[0].values.length > 0 ? result[0].values[0][0] : 0;
    }
    /** Get event count by type */
    getEventCountByType(sessionId, eventType) {
        if (!this.ready) {
            return 0;
        }
        const result = this.db.exec('SELECT COUNT(*) as count FROM events WHERE session_id = ? AND event_type = ?', [sessionId, eventType]);
        return result.length > 0 && result[0].values.length > 0 ? result[0].values[0][0] : 0;
    }
    /** Get database file size in bytes */
    getDbSize() {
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
        }
        catch {
            return 0;
        }
    }
    /** Save the in-memory DB to disk */
    saveToDisk() {
        if (!this.ready) {
            return;
        }
        try {
            const data = this.db.export();
            const buffer = Buffer.from(data);
            fs.writeFileSync(this.dbPath, buffer);
            this.dirty = false;
        }
        catch (err) {
            logger_1.logger.error('SqliteStore', 'Error saving DB to disk', err);
        }
    }
    close() {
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
            logger_1.logger.info('SqliteStore', 'Database closed and saved');
        }
        catch (err) {
            logger_1.logger.error('SqliteStore', 'Error closing database', err);
        }
    }
}
exports.SqliteStore = SqliteStore;
//# sourceMappingURL=SqliteStore.js.map