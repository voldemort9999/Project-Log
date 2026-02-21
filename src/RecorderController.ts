import * as vscode from 'vscode';
import * as path from 'path';
import * as os from 'os';
import { StorageManager, RecordingStats } from './storage/StorageManager';
import { KeystrokeRecorder } from './recorders/KeystrokeRecorder';
import { MouseRecorder } from './recorders/MouseRecorder';
import { FileChangeRecorder } from './recorders/FileChangeRecorder';
import { TerminalRecorder } from './recorders/TerminalRecorder';
import { EditorStateRecorder } from './recorders/EditorStateRecorder';
import { ClipboardRecorder } from './recorders/ClipboardRecorder';
import { DiagnosticsRecorder } from './recorders/DiagnosticsRecorder';
import { GitRecorder } from './recorders/GitRecorder';
import { AudioRecorder } from './recorders/AudioRecorder';
import { WebcamRecorder } from './recorders/WebcamRecorder';
import { BrowserProxyRecorder } from './recorders/BrowserProxyRecorder';
import { logger } from './utils/logger';
import { formatDuration, formatFileSize } from './utils/timestampUtils';

export type RecordingState = 'idle' | 'recording' | 'paused';

export interface RecorderSettings {
    keystrokes: boolean;
    mouse: boolean;
    fileChanges: boolean;
    terminal: boolean;
    editorState: boolean;
    clipboard: boolean;
    diagnostics: boolean;
    git: boolean;
    audio: boolean;
    webcam: boolean;
    browser: boolean;
    outputFolder: string;
    audioDeviceId: string;
    audioSampleRate: number;
    audioChannels: number;
    videoDeviceId: string;
    videoFps: number;
    videoResolution: string;
    videoSource: string;
    proxyAutoDetect: boolean;
    proxyPort: number;
    watchPorts: number[];
}

/**
 * Master controller that manages the recording session lifecycle.
 * Starts/stops all enabled recorders, coordinates with the panel,
 * and manages the status bar.
 */
export class RecorderController {
    private storage: StorageManager;
    private state: RecordingState = 'idle';
    private statsInterval: ReturnType<typeof setInterval> | null = null;

    // Recorders
    private keystrokeRecorder: KeystrokeRecorder;
    private mouseRecorder: MouseRecorder;
    private fileChangeRecorder: FileChangeRecorder;
    private terminalRecorder: TerminalRecorder;
    private editorStateRecorder: EditorStateRecorder;
    private clipboardRecorder: ClipboardRecorder;
    private diagnosticsRecorder: DiagnosticsRecorder;
    private gitRecorder: GitRecorder;
    private audioRecorder: AudioRecorder;
    private webcamRecorder: WebcamRecorder;
    private browserProxyRecorder: BrowserProxyRecorder;

    // Settings
    private settings: RecorderSettings;

    // Callbacks
    private onStatsUpdate?: (stats: RecordingStats) => void;
    private onStateChange?: (state: RecordingState) => void;
    private onLogMessage?: (message: string) => void;

    constructor() {
        this.storage = new StorageManager();

        this.keystrokeRecorder = new KeystrokeRecorder(this.storage);
        this.mouseRecorder = new MouseRecorder(this.storage);
        this.fileChangeRecorder = new FileChangeRecorder(this.storage);
        this.terminalRecorder = new TerminalRecorder(this.storage);
        this.editorStateRecorder = new EditorStateRecorder(this.storage);
        this.clipboardRecorder = new ClipboardRecorder(this.storage);
        this.diagnosticsRecorder = new DiagnosticsRecorder(this.storage);
        this.gitRecorder = new GitRecorder(this.storage);
        this.audioRecorder = new AudioRecorder(this.storage);
        this.webcamRecorder = new WebcamRecorder(this.storage);
        this.browserProxyRecorder = new BrowserProxyRecorder(this.storage);

        // Wire terminal port detection → browser proxy
        this.terminalRecorder.on('port_detected', (port: number) => {
            this.browserProxyRecorder.onPortDetected(port);
            this.log(`Dev server detected on port ${port}`);
        });

        // Default settings
        this.settings = this.defaultSettings();
    }

    /** Register callback for stats updates (called every 1s while recording) */
    onStats(callback: (stats: RecordingStats) => void): void {
        this.onStatsUpdate = callback;
    }

    /** Register callback for state changes */
    onState(callback: (state: RecordingState) => void): void {
        this.onStateChange = callback;
    }

    /** Register callback for log messages */
    onLog(callback: (message: string) => void): void {
        this.onLogMessage = callback;
    }

    /** Update settings from panel */
    updateSettings(newSettings: Partial<RecorderSettings>): void {
        this.settings = { ...this.settings, ...newSettings };
        // Update browser proxy settings
        this.browserProxyRecorder.configure({
            autoDetect: this.settings.proxyAutoDetect,
            watchPorts: this.settings.watchPorts,
        });
        // Update webcam settings
        this.webcamRecorder.configure(
            this.settings.videoFps,
            this.settings.videoResolution,
            this.settings.videoSource
        );
    }

    /** Start recording */
    async startRecording(): Promise<void> {
        if (this.state === 'recording') { return; }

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

            logger.info('RecorderController', 'Recording started');
        } catch (err) {
            logger.error('RecorderController', 'Failed to start recording', err);
            this.log(`ERROR: Failed to start recording — ${err}`);
            vscode.window.showErrorMessage(`DevRecorder: Failed to start recording. ${err}`);
        }
    }

    /** Pause recording */
    pauseRecording(): void {
        if (this.state !== 'recording') { return; }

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
        logger.info('RecorderController', 'Recording paused');
    }

    /** Resume from pause */
    resumeRecording(): void {
        if (this.state !== 'paused') { return; }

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
        logger.info('RecorderController', 'Recording resumed');
    }

    /** Stop recording completely */
    async stopRecording(): Promise<void> {
        if (this.state === 'idle') { return; }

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
        const summary = `Session recorded: ${finalStats.totalEvents} events, ${formatDuration(finalStats.durationMs)}. DB: ${formatFileSize(finalStats.dbSizeBytes)}.`;
        this.log(`⏹ ${summary}`);
        if (session) {
            this.log(`Saved to: ${session.sessionDir}`);
        }
        vscode.window.showInformationMessage(`DevRecorder: ${summary}`);
        logger.info('RecorderController', summary);
    }

    /** Handle audio chunk from WebView */
    handleAudioChunk(data: { data: string; timestamp: number; sampleRate?: number; channels?: number }): void {
        this.audioRecorder.handleAudioChunk(data);
    }

    /** Handle video chunk from WebView */
    handleVideoChunk(data: { data: string; timestamp: number; fps?: number; resolution?: string; source?: string }): void {
        this.webcamRecorder.handleVideoChunk(data);
    }

    getState(): RecordingState {
        return this.state;
    }

    getStats(): RecordingStats {
        return this.storage.getStats();
    }

    private startEnabledRecorders(): void {
        if (this.settings.keystrokes) { this.keystrokeRecorder.start(); }
        if (this.settings.mouse) { this.mouseRecorder.start(); }
        if (this.settings.fileChanges) { this.fileChangeRecorder.start(); }
        if (this.settings.terminal) { this.terminalRecorder.start(); }
        if (this.settings.editorState) { this.editorStateRecorder.start(); }
        if (this.settings.clipboard) { this.clipboardRecorder.start(); }
        if (this.settings.diagnostics) { this.diagnosticsRecorder.start(); }
        if (this.settings.git) { this.gitRecorder.start(); }
        if (this.settings.audio) { this.audioRecorder.start(); }
        if (this.settings.webcam) { this.webcamRecorder.start(); }
        if (this.settings.browser) { this.browserProxyRecorder.start(); }
    }

    private stopAllRecorders(): void {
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

    private log(message: string): void {
        this.onLogMessage?.(message);
    }

    private defaultSettings(): RecorderSettings {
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

    dispose(): void {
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
