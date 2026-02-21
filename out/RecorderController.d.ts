import { RecordingStats } from './storage/StorageManager';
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
export declare class RecorderController {
    private storage;
    private state;
    private statsInterval;
    private keystrokeRecorder;
    private mouseRecorder;
    private fileChangeRecorder;
    private terminalRecorder;
    private editorStateRecorder;
    private clipboardRecorder;
    private diagnosticsRecorder;
    private gitRecorder;
    private audioRecorder;
    private webcamRecorder;
    private browserProxyRecorder;
    private settings;
    private onStatsUpdate?;
    private onStateChange?;
    private onLogMessage?;
    constructor();
    /** Register callback for stats updates (called every 1s while recording) */
    onStats(callback: (stats: RecordingStats) => void): void;
    /** Register callback for state changes */
    onState(callback: (state: RecordingState) => void): void;
    /** Register callback for log messages */
    onLog(callback: (message: string) => void): void;
    /** Update settings from panel */
    updateSettings(newSettings: Partial<RecorderSettings>): void;
    /** Start recording */
    startRecording(): Promise<void>;
    /** Pause recording */
    pauseRecording(): void;
    /** Resume from pause */
    resumeRecording(): void;
    /** Stop recording completely */
    stopRecording(): Promise<void>;
    /** Handle audio chunk from WebView */
    handleAudioChunk(data: {
        data: string;
        timestamp: number;
        sampleRate?: number;
        channels?: number;
    }): void;
    /** Handle video chunk from WebView */
    handleVideoChunk(data: {
        data: string;
        timestamp: number;
        fps?: number;
        resolution?: string;
        source?: string;
    }): void;
    getState(): RecordingState;
    getStats(): RecordingStats;
    private startEnabledRecorders;
    private stopAllRecorders;
    private log;
    private defaultSettings;
    dispose(): void;
}
//# sourceMappingURL=RecorderController.d.ts.map