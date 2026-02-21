import * as path from 'path';
import * as fs from 'fs';
import { StorageManager } from '../storage/StorageManager';
import { logger } from '../utils/logger';

/**
 * Webcam/OBS Virtual Camera recorder — coordinates with the WebView panel.
 * Video capture runs in the WebView (MediaRecorder API), and chunks are sent
 * to this module via postMessage for disk storage.
 * 
 * The actual MediaRecorder logic lives in panel.js.
 * This class handles receiving video chunks, writing them to disk,
 * and storing metadata in SQLite.
 */
export class WebcamRecorder {
    private storage: StorageManager;
    private recording = false;
    private chunkIndex = 0;
    private lastChunkStartedAt = 0;
    private currentFps = 30;
    private currentResolution = '720p';
    private currentSource = 'webcam';

    constructor(storage: StorageManager) {
        this.storage = storage;
    }

    /** Called when a video chunk arrives from the WebView */
    handleVideoChunk(data: {
        data: string;
        timestamp: number;
        fps?: number;
        resolution?: string;
        source?: string;
    }): void {
        if (!this.recording) { return; }

        const session = this.storage.getSession();
        if (!session) { return; }

        try {
            const base64Data = data.data.split(',')[1];
            if (!base64Data) { return; }

            const buffer = Buffer.from(base64Data, 'base64');
            const filename = `video_${data.timestamp}_${this.chunkIndex}.webm`;
            const filePath = path.join(session.sessionDir, 'video', filename);
            fs.writeFileSync(filePath, buffer);

            const endedAt = data.timestamp;
            const startedAt = this.lastChunkStartedAt || data.timestamp;
            const durationMs = endedAt - startedAt;

            this.storage.storeVideoSegment({
                startedAt,
                endedAt,
                filePath,
                fps: data.fps ?? this.currentFps,
                resolution: data.resolution ?? this.currentResolution,
                source: data.source ?? this.currentSource,
            });

            this.lastChunkStartedAt = data.timestamp;
            this.chunkIndex++;
            logger.debug('WebcamRecorder', `Video chunk saved: ${filename} (${buffer.length} bytes)`);
        } catch (err) {
            logger.error('WebcamRecorder', 'Error saving video chunk', err);
        }
    }

    /** Set recording parameters */
    configure(fps: number, resolution: string, source: string): void {
        this.currentFps = fps;
        this.currentResolution = resolution;
        this.currentSource = source;
    }

    start(): void {
        this.recording = true;
        this.chunkIndex = 0;
        this.lastChunkStartedAt = Date.now();
        logger.info('WebcamRecorder', 'Started (waiting for WebView chunks)');
    }

    stop(): void {
        this.recording = false;
        logger.info('WebcamRecorder', 'Stopped');
    }

    isRecording(): boolean {
        return this.recording;
    }

    dispose(): void {
        this.stop();
    }
}
