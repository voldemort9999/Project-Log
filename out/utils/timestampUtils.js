"use strict";
/**
 * Timestamp utility functions for DevRecorder.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.nowMs = nowMs;
exports.formatSessionTimestamp = formatSessionTimestamp;
exports.formatDuration = formatDuration;
exports.formatFileSize = formatFileSize;
/** Returns current Unix timestamp in milliseconds */
function nowMs() {
    return Date.now();
}
/** Formats a timestamp for session directory naming: YYYYMMDD_HHMMSS */
function formatSessionTimestamp(date) {
    const d = date ?? new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mi = String(d.getMinutes()).padStart(2, '0');
    const ss = String(d.getSeconds()).padStart(2, '0');
    return `${yyyy}${mm}${dd}_${hh}${mi}${ss}`;
}
/** Formats milliseconds into HH:MM:SS for display */
function formatDuration(ms) {
    const totalSeconds = Math.floor(ms / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    if (hours > 0) {
        return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    }
    return `${minutes}:${String(seconds).padStart(2, '0')}`;
}
/** Returns human-readable file size */
function formatFileSize(bytes) {
    if (bytes < 1024) {
        return `${bytes}B`;
    }
    if (bytes < 1024 * 1024) {
        return `${(bytes / 1024).toFixed(1)}KB`;
    }
    if (bytes < 1024 * 1024 * 1024) {
        return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
    }
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)}GB`;
}
//# sourceMappingURL=timestampUtils.js.map