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
exports.RecorderController = void 0;
const vscode = __importStar(require("vscode"));
const path = __importStar(require("path"));
const os = __importStar(require("os"));
const StorageManager_1 = require("./storage/StorageManager");
const KeystrokeRecorder_1 = require("./recorders/KeystrokeRecorder");
const MouseRecorder_1 = require("./recorders/MouseRecorder");
const FileChangeRecorder_1 = require("./recorders/FileChangeRecorder");
const TerminalRecorder_1 = require("./recorders/TerminalRecorder");
const EditorStateRecorder_1 = require("./recorders/EditorStateRecorder");
const ClipboardRecorder_1 = require("./recorders/ClipboardRecorder");
const DiagnosticsRecorder_1 = require("./recorders/DiagnosticsRecorder");
const GitRecorder_1 = require("./recorders/GitRecorder");
const AudioRecorder_1 = require("./recorders/AudioRecorder");
const WebcamRecorder_1 = require("./recorders/WebcamRecorder");
const BrowserProxyRecorder_1 = require("./recorders/BrowserProxyRecorder");
const logger_1 = require("./utils/logger");
const timestampUtils_1 = require("./utils/timestampUtils");
/**
 * Master controller that manages the recording session lifecycle.
 * Starts/stops all enabled recorders, coordinates with the panel,
 * and manages the status bar.
 */
class RecorderController {
    constructor() {
        this.state = 'idle';
        this.statsInterval = null;
        this.storage = new StorageManager_1.StorageManager();
        this.keystrokeRecorder = new KeystrokeRecorder_1.KeystrokeRecorder(this.storage);
        this.mouseRecorder = new MouseRecorder_1.MouseRecorder(this.storage);
        this.fileChangeRecorder = new FileChangeRecorder_1.FileChangeRecorder(this.storage);
        this.terminalRecorder = new TerminalRecorder_1.TerminalRecorder(this.storage);
        this.editorStateRecorder = new EditorStateRecorder_1.EditorStateRecorder(this.storage);
        this.clipboardRecorder = new ClipboardRecorder_1.ClipboardRecorder(this.storage);
        this.diagnosticsRecorder = new DiagnosticsRecorder_1.DiagnosticsRecorder(this.storage);
        this.gitRecorder = new GitRecorder_1.GitRecorder(this.storage);
        this.audioRecorder = new AudioRecorder_1.AudioRecorder(this.storage);
        this.webcamRecorder = new WebcamRecorder_1.WebcamRecorder(this.storage);
        this.browserProxyRecorder = new BrowserProxyRecorder_1.BrowserProxyRecorder(this.storage);
        // Wire terminal port detection → browser proxy
        this.terminalRecorder.on('port_detected', (port) => {
            this.browserProxyRecorder.onPortDetected(port);
            this.log(`Dev server detected on port ${port}`);
        });
        // Default settings
        this.settings = this.defaultSettings();
    }
    /** Register callback for stats updates (called every 1s while recording) */
    onStats(callback) {
        this.onStatsUpdate = callback;
    }
    /** Register callback for state changes */
    onState(callback) {
        this.onStateChange = callback;
    }
    /** Register callback for log messages */
    onLog(callback) {
        this.onLogMessage = callback;
    }
    /** Update settings from panel */
    updateSettings(newSettings) {
        this.settings = { ...this.settings, ...newSettings };
        // Update browser proxy settings
        this.browserProxyRecorder.configure({
            autoDetect: this.settings.proxyAutoDetect,
            watchPorts: this.settings.watchPorts,
        });
        // Update webcam settings
        this.webcamRecorder.configure(this.settings.videoFps, this.settings.videoResolution, this.settings.videoSource);
    }
    /** Start recording */
    async startRecording() {
        if (this.state === 'recording') {
            return;
        }
        try {
            // Initialize storage session (async — sql.js WASM init)
            const session = await this.storage.startSession(this.settings.outputFolder);
            this.log(`Session started: ${session.id}`);
            this.log(`Output: ${session.sessionDir}`);
            // Start enabled recorders
            if (this.settings.keystrokes) {
                this.keystrokeRecorder.start();
                this.log('✓ Keystroke recording enabled');
            }
            if (this.settings.mouse) {
                this.mouseRecorder.start();
                this.log('✓ Mouse/cursor recording enabled');
            }
            if (this.settings.fileChanges) {
                this.fileChangeRecorder.start();
                this.log('✓ File change recording enabled');
            }
            if (this.settings.terminal) {
                this.terminalRecorder.start();
                this.log('✓ Terminal recording enabled');
            }
            if (this.settings.editorState) {
                this.editorStateRecorder.start();
                this.log('✓ Editor state recording enabled');
            }
            if (this.settings.clipboard) {
                this.clipboardRecorder.start();
                this.log('✓ Clipboard recording enabled');
            }
            if (this.settings.diagnostics) {
                this.diagnosticsRecorder.start();
                this.log('✓ Diagnostics recording enabled');
            }
            if (this.settings.git) {
                this.gitRecorder.start();
                this.log('✓ Git recording enabled');
            }
            if (this.settings.audio) {
                this.audioRecorder.start();
                this.log('✓ Audio recording enabled (waiting for WebView)');
            }
            if (this.settings.webcam) {
                this.webcamRecorder.start();
                this.log('✓ Webcam recording enabled (waiting for WebView)');
            }
            if (this.settings.browser) {
                this.browserProxyRecorder.start();
                this.log('✓ Browser proxy recording enabled');
            }
            // Start stats polling (every 1s)
            this.statsInterval = setInterval(() => {
                if (this.onStatsUpdate) {
                    this.onStatsUpdate(this.storage.getStats());
                }
            }, 1000);
            this.state = 'recording';
            this.onStateChange?.('recording');
            this.storage.store('session_started', { settings: this.settings });
            logger_1.logger.info('RecorderController', 'Recording started');
        }
        catch (err) {
            logger_1.logger.error('RecorderController', 'Failed to start recording', err);
            this.log(`ERROR: Failed to start recording — ${err}`);
            vscode.window.showErrorMessage(`DevRecorder: Failed to start recording. ${err}`);
        }
    }
    /** Pause recording */
    pauseRecording() {
        if (this.state !== 'recording') {
            return;
        }
        // Stop all recorders but keep session alive
        this.stopAllRecorders();
        this.storage.store('session_paused', {});
        // Stop stats polling
        if (this.statsInterval) {
            clearInterval(this.statsInterval);
            this.statsInterval = null;
        }
        this.state = 'paused';
        this.onStateChange?.('paused');
        this.log('⏸ Recording paused');
        logger_1.logger.info('RecorderController', 'Recording paused');
    }
    /** Resume from pause */
    resumeRecording() {
        if (this.state !== 'paused') {
            return;
        }
        // Restart all enabled recorders
        this.startEnabledRecorders();
        this.storage.store('session_resumed', {});
        // Resume stats polling
        this.statsInterval = setInterval(() => {
            if (this.onStatsUpdate) {
                this.onStatsUpdate(this.storage.getStats());
            }
        }, 1000);
        this.state = 'recording';
        this.onStateChange?.('recording');
        this.log('▶ Recording resumed');
        logger_1.logger.info('RecorderController', 'Recording resumed');
    }
    /** Stop recording completely */
    async stopRecording() {
        if (this.state === 'idle') {
            return;
        }
        // Stop stats polling
        if (this.statsInterval) {
            clearInterval(this.statsInterval);
            this.statsInterval = null;
        }
        // Stop all recorders
        this.stopAllRecorders();
        // Get final stats before closing
        const finalStats = this.storage.getStats();
        const session = this.storage.getSession();
        // Close session
        await this.storage.stopSession();
        this.state = 'idle';
        this.onStateChange?.('idle');
        // Show summary notification
        const summary = `Session recorded: ${finalStats.totalEvents} events, ${(0, timestampUtils_1.formatDuration)(finalStats.durationMs)}. DB: ${(0, timestampUtils_1.formatFileSize)(finalStats.dbSizeBytes)}.`;
        this.log(`⏹ ${summary}`);
        if (session) {
            this.log(`Saved to: ${session.sessionDir}`);
        }
        vscode.window.showInformationMessage(`DevRecorder: ${summary}`);
        logger_1.logger.info('RecorderController', summary);
    }
    /** Handle audio chunk from WebView */
    handleAudioChunk(data) {
        this.audioRecorder.handleAudioChunk(data);
    }
    /** Handle video chunk from WebView */
    handleVideoChunk(data) {
        this.webcamRecorder.handleVideoChunk(data);
    }
    getState() {
        return this.state;
    }
    getStats() {
        return this.storage.getStats();
    }
    startEnabledRecorders() {
        if (this.settings.keystrokes) {
            this.keystrokeRecorder.start();
        }
        if (this.settings.mouse) {
            this.mouseRecorder.start();
        }
        if (this.settings.fileChanges) {
            this.fileChangeRecorder.start();
        }
        if (this.settings.terminal) {
            this.terminalRecorder.start();
        }
        if (this.settings.editorState) {
            this.editorStateRecorder.start();
        }
        if (this.settings.clipboard) {
            this.clipboardRecorder.start();
        }
        if (this.settings.diagnostics) {
            this.diagnosticsRecorder.start();
        }
        if (this.settings.git) {
            this.gitRecorder.start();
        }
        if (this.settings.audio) {
            this.audioRecorder.start();
        }
        if (this.settings.webcam) {
            this.webcamRecorder.start();
        }
        if (this.settings.browser) {
            this.browserProxyRecorder.start();
        }
    }
    stopAllRecorders() {
        this.keystrokeRecorder.stop();
        this.mouseRecorder.stop();
        this.fileChangeRecorder.stop();
        this.terminalRecorder.stop();
        this.editorStateRecorder.stop();
        this.clipboardRecorder.stop();
        this.diagnosticsRecorder.stop();
        this.gitRecorder.stop();
        this.audioRecorder.stop();
        this.webcamRecorder.stop();
        this.browserProxyRecorder.stop();
    }
    log(message) {
        this.onLogMessage?.(message);
    }
    defaultSettings() {
        const workspaceFolders = vscode.workspace.workspaceFolders;
        const defaultOutput = workspaceFolders?.[0]
            ? path.join(workspaceFolders[0].uri.fsPath, 'recordings')
            : path.join(os.homedir(), 'DevRecorder', 'recordings');
        return {
            keystrokes: true,
            mouse: true,
            fileChanges: true,
            terminal: true,
            editorState: true,
            clipboard: true,
            diagnostics: true,
            git: true,
            audio: false,
            webcam: false,
            browser: true,
            outputFolder: defaultOutput,
            audioDeviceId: '',
            audioSampleRate: 44100,
            audioChannels: 1,
            videoDeviceId: '',
            videoFps: 30,
            videoResolution: '720p',
            videoSource: 'webcam',
            proxyAutoDetect: true,
            proxyPort: 3001,
            watchPorts: [3000, 5173, 8080, 4200, 8000],
        };
    }
    dispose() {
        this.stopAllRecorders();
        this.keystrokeRecorder.dispose();
        this.mouseRecorder.dispose();
        this.fileChangeRecorder.dispose();
        this.terminalRecorder.dispose();
        this.editorStateRecorder.dispose();
        this.clipboardRecorder.dispose();
        this.diagnosticsRecorder.dispose();
        this.gitRecorder.dispose();
        this.audioRecorder.dispose();
        this.webcamRecorder.dispose();
        this.browserProxyRecorder.dispose();
        if (this.statsInterval) {
            clearInterval(this.statsInterval);
        }
    }
}
exports.RecorderController = RecorderController;
//# sourceMappingURL=RecorderController.js.map