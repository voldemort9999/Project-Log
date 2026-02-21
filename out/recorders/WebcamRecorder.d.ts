import { StorageManager } from '../storage/StorageManager';
/**
 * Webcam/OBS Virtual Camera recorder — coordinates with the WebView panel.
 * Video capture runs in the WebView (MediaRecorder API), and chunks are sent
 * to this module via postMessage for disk storage.
 *
 * The actual MediaRecorder logic lives in panel.js.
 * This class handles receiving video chunks, writing them to disk,
 * and storing metadata in SQLite.
 */
export declare class WebcamRecorder {
    private storage;
    private recording;
    private chunkIndex;
    private lastChunkStartedAt;
    private currentFps;
    private currentResolution;
    private currentSource;
    constructor(storage: StorageManager);
    /** Called when a video chunk arrives from the WebView */
    handleVideoChunk(data: {
        data: string;
        timestamp: number;
        fps?: number;
        resolution?: string;
        source?: string;
    }): void;
    /** Set recording parameters */
    configure(fps: number, resolution: string, source: string): void;
    start(): void;
    stop(): void;
    isRecording(): boolean;
    dispose(): void;
}
//# sourceMappingURL=WebcamRecorder.d.ts.map