/**
 * Timestamp utility functions for DevRecorder.
 */
/** Returns current Unix timestamp in milliseconds */
export declare function nowMs(): number;
/** Formats a timestamp for session directory naming: YYYYMMDD_HHMMSS */
export declare function formatSessionTimestamp(date?: Date): string;
/** Formats milliseconds into HH:MM:SS for display */
export declare function formatDuration(ms: number): string;
/** Returns human-readable file size */
export declare function formatFileSize(bytes: number): string;
//# sourceMappingURL=timestampUtils.d.ts.map