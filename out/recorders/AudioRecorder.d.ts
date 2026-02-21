import { StorageManager } from '../storage/StorageManager';
/**
 * Audio recorder — coordinates with the WebView panel.
 * Audio capture runs in the WebView (MediaRecorder API), and chunks are sent
 * to this module via postMessage for disk storage.
 *
 * The actual MediaRecorder logic lives in panel.js.
 * This class handles receiving audio chunks, writing them to disk,
 * and storing metadata in SQLite.
 */
export declare class AudioRecorder {
    private storage;
    private recording;
    private chunkIndex;
    private lastChunkStartedAt;
    constructor(storage: StorageManager);
    /** Called when an audio chunk arrives from the WebView */
    handleAudioChunk(data: {
        data: string;
        timestamp: number;
        sampleRate?: number;
        channels?: number;
    }): void;
    start(): void;
    stop(): void;
    isRecording(): boolean;
    dispose(): void;
}
//# sourceMappingURL=AudioRecorder.d.ts.map