import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import { StorageManager } from '../storage/StorageManager';
import { logger } from '../utils/logger';

/**
 * Audio recorder — coordinates with the WebView panel.
 * Audio capture runs in the WebView (MediaRecorder API), and chunks are sent
 * to this module via postMessage for disk storage.
 * 
 * The actual MediaRecorder logic lives in panel.js.
 * This class handles receiving audio chunks, writing them to disk,
 * and storing metadata in SQLite.
 */
export class AudioRecorder {
    private storage: StorageManager;
    private recording = false;
    private chunkIndex = 0;
    private lastChunkStartedAt = 0;

    constructor(storage: StorageManager) {
        this.storage = storage;
    }

    /** Called when an audio chunk arrives from the WebView */
    handleAudioChunk(data: { data: string; timestamp: number; sampleRate?: number; channels?: number }): void {
        if (!this.recording) { return; }

        const session = this.storage.getSession();
        if (!session) { return; }

        try {
            // data.data is a base64 data URL: "data:audio/webm;codecs=opus;base64,..."
            const base64Data = data.data.split(',')[1];
            if (!base64Data) { return; }

            const buffer = Buffer.from(base64Data, 'base64');
            const filename = `audio_${data.timestamp}_${this.chunkIndex}.webm`;
            const filePath = path.join(session.sessionDir, 'audio', filename);
            fs.writeFileSync(filePath, buffer);

            const endedAt = data.timestamp;
            const startedAt = this.lastChunkStartedAt || data.timestamp;
            const durationMs = endedAt - startedAt;

            this.storage.storeAudioSegment({
                startedAt,
                endedAt,
                filePath,
                durationMs: durationMs > 0 ? durationMs : 30000,
                sampleRate: data.sampleRate ?? 44100,
                channels: data.channels ?? 1,
            });

            this.lastChunkStartedAt = data.timestamp;
            this.chunkIndex++;
            logger.debug('AudioRecorder', `Audio chunk saved: ${filename} (${buffer.length} bytes)`);
        } catch (err) {
            logger.error('AudioRecorder', 'Error saving audio chunk', err);
        }
    }

    start(): void {
        this.recording = true;
        this.chunkIndex = 0;
        this.lastChunkStartedAt = Date.now();
        logger.info('AudioRecorder', 'Started (waiting for WebView chunks)');
    }

    stop(): void {
        this.recording = false;
        logger.info('AudioRecorder', 'Stopped');
    }

    isRecording(): boolean {
        return this.recording;
    }

    dispose(): void {
        this.stop();
    }
}
