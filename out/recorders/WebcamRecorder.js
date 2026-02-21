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
exports.WebcamRecorder = void 0;
const path = __importStar(require("path"));
const fs = __importStar(require("fs"));
const logger_1 = require("../utils/logger");
/**
 * Webcam/OBS Virtual Camera recorder — coordinates with the WebView panel.
 * Video capture runs in the WebView (MediaRecorder API), and chunks are sent
 * to this module via postMessage for disk storage.
 *
 * The actual MediaRecorder logic lives in panel.js.
 * This class handles receiving video chunks, writing them to disk,
 * and storing metadata in SQLite.
 */
class WebcamRecorder {
    constructor(storage) {
        this.recording = false;
        this.chunkIndex = 0;
        this.lastChunkStartedAt = 0;
        this.currentFps = 30;
        this.currentResolution = '720p';
        this.currentSource = 'webcam';
        this.storage = storage;
    }
    /** Called when a video chunk arrives from the WebView */
    handleVideoChunk(data) {
        if (!this.recording) {
            return;
        }
        const session = this.storage.getSession();
        if (!session) {
            return;
        }
        try {
            const base64Data = data.data.split(',')[1];
            if (!base64Data) {
                return;
            }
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
            logger_1.logger.debug('WebcamRecorder', `Video chunk saved: ${filename} (${buffer.length} bytes)`);
        }
        catch (err) {
            logger_1.logger.error('WebcamRecorder', 'Error saving video chunk', err);
        }
    }
    /** Set recording parameters */
    configure(fps, resolution, source) {
        this.currentFps = fps;
        this.currentResolution = resolution;
        this.currentSource = source;
    }
    start() {
        this.recording = true;
        this.chunkIndex = 0;
        this.lastChunkStartedAt = Date.now();
        logger_1.logger.info('WebcamRecorder', 'Started (waiting for WebView chunks)');
    }
    stop() {
        this.recording = false;
        logger_1.logger.info('WebcamRecorder', 'Stopped');
    }
    isRecording() {
        return this.recording;
    }
    dispose() {
        this.stop();
    }
}
exports.WebcamRecorder = WebcamRecorder;
//# sourceMappingURL=WebcamRecorder.js.map