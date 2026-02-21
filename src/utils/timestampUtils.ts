/**
 * Timestamp utility functions for DevRecorder.
 */

/** Returns current Unix timestamp in milliseconds */
export function nowMs(): number {
    return Date.now();
}

/** Formats a timestamp for session directory naming: YYYYMMDD_HHMMSS */
export function formatSessionTimestamp(date?: Date): string {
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
export function formatDuration(ms: number): string {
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
export function formatFileSize(bytes: number): string {
    if (bytes < 1024) { return `${bytes}B`; }
    if (bytes < 1024 * 1024) { return `${(bytes / 1024).toFixed(1)}KB`; }
    if (bytes < 1024 * 1024 * 1024) { return `${(bytes / (1024 * 1024)).toFixed(1)}MB`; }
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)}GB`;
}
