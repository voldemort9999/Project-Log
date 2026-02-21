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
exports.StorageManager = void 0;
const path = __importStar(require("path"));
const fs = __importStar(require("fs"));
const os = __importStar(require("os"));
const vscode = __importStar(require("vscode"));
const uuid_1 = require("uuid");
const SqliteStore_1 = require("./SqliteStore");
const JsonStore_1 = require("./JsonStore");
const logger_1 = require("../utils/logger");
const timestampUtils_1 = require("../utils/timestampUtils");
/**
 * Central data storage handler.
 * Buffers events and batch-writes to SQLite every 500ms.
 * Also streams to JSONL for human-readable backup.
 */
class StorageManager {
    constructor() {
        this.sqliteStore = null;
        this.jsonStore = null;
        this.session = null;
        this.queue = [];
        this.sequence = 0;
        this.flushInterval = null;
        this.stats = this.emptyStats();
    }
    /** Start a new recording session — creates dirs, DB, JSONL */
    async startSession(outputFolder) {
        const sessionId = (0, uuid_1.v4)();
        const timestamp = (0, timestampUtils_1.formatSessionTimestamp)();
        const sessionDirName = `session_${timestamp}`;
        const sessionDir = path.join(outputFolder, sessionDirName);
        // Create directories
        fs.mkdirSync(sessionDir, { recursive: true });
        fs.mkdirSync(path.join(sessionDir, 'audio'), { recursive: true });
        fs.mkdirSync(path.join(sessionDir, 'video'), { recursive: true });
        const dbPath = path.join(sessionDir, `session_${timestamp}.db`);
        const jsonlPath = path.join(sessionDir, `session_${timestamp}_events.jsonl`);
        // Initialize stores
        this.sqliteStore = new SqliteStore_1.SqliteStore(dbPath);
        await this.sqliteStore.init(); // sql.js requires async WASM init
        this.jsonStore = new JsonStore_1.JsonStore(jsonlPath);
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
        logger_1.logger.info('StorageManager', `Session started: ${sessionId} → ${sessionDir}`);
        return this.session;
    }
    /** Queue an event for storage */
    store(eventType, payload) {
        if (!this.session) {
            return;
        }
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
    storeFileSnapshot(data) {
        if (!this.session || !this.sqliteStore) {
            return;
        }
        try {
            this.sqliteStore.storeFileSnapshot({
                sessionId: this.session.id,
                timestamp: Date.now(),
                ...data,
            });
        }
        catch (err) {
            logger_1.logger.error('StorageManager', 'Failed to store file snapshot', err);
        }
    }
    /** Store terminal output (direct write) */
    storeTerminalOutput(data) {
        if (!this.session || !this.sqliteStore) {
            return;
        }
        try {
            this.sqliteStore.storeTerminalOutput({
                sessionId: this.session.id,
                timestamp: Date.now(),
                ...data,
            });
            this.stats.terminalLines++;
        }
        catch (err) {
            logger_1.logger.error('StorageManager', 'Failed to store terminal output', err);
        }
    }
    /** Store audio segment metadata */
    storeAudioSegment(data) {
        if (!this.session || !this.sqliteStore) {
            return;
        }
        try {
            this.sqliteStore.storeAudioSegment({ sessionId: this.session.id, ...data });
        }
        catch (err) {
            logger_1.logger.error('StorageManager', 'Failed to store audio segment', err);
        }
    }
    /** Store video segment metadata */
    storeVideoSegment(data) {
        if (!this.session || !this.sqliteStore) {
            return;
        }
        try {
            this.sqliteStore.storeVideoSegment({ sessionId: this.session.id, ...data });
        }
        catch (err) {
            logger_1.logger.error('StorageManager', 'Failed to store video segment', err);
        }
    }
    /** Store a browser event from the proxy */
    storeBrowserEvent(data) {
        if (!this.session || !this.sqliteStore) {
            return;
        }
        try {
            this.sqliteStore.storeBrowserEvent({
                sessionId: this.session.id,
                timestamp: data.timestamp,
                pageUrl: data.pageUrl,
                eventType: data.eventType,
                payload: JSON.stringify(data.payload),
            });
        }
        catch (err) {
            logger_1.logger.error('StorageManager', 'Failed to store browser event', err);
        }
    }
    /** Get current session info */
    getSession() {
        return this.session;
    }
    /** Get live stats */
    getStats() {
        if (this.session) {
            this.stats.durationMs = Date.now() - this.session.startedAt;
            this.stats.dbSizeBytes = this.sqliteStore?.getDbSize() ?? 0;
        }
        return { ...this.stats };
    }
    /** Flush queued events to SQLite */
    flush() {
        if (this.queue.length === 0 || !this.sqliteStore) {
            return;
        }
        const batch = this.queue.splice(0);
        try {
            this.sqliteStore.insertEvents(batch);
        }
        catch (err) {
            logger_1.logger.error('StorageManager', `Failed to flush ${batch.length} events`, err);
            // Re-queue failed events
            this.queue.unshift(...batch);
        }
    }
    /** Stop the session and finalize all storage */
    async stopSession() {
        if (!this.session) {
            return;
        }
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
        }
        catch (err) {
            logger_1.logger.error('StorageManager', 'Failed to end session in DB', err);
        }
        // Close stores
        this.sqliteStore?.close();
        this.sqliteStore = null;
        await this.jsonStore?.close();
        this.jsonStore = null;
        logger_1.logger.info('StorageManager', `Session stopped: ${this.session.id}. Total events: ${this.stats.totalEvents}`);
        this.session = null;
    }
    updateStatsByType(eventType) {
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
    emptyStats() {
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
exports.StorageManager = StorageManager;
//# sourceMappingURL=StorageManager.js.map