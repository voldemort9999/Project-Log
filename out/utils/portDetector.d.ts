/**
 * Detects localhost ports from terminal output strings.
 * Scans for common dev server URL patterns.
 */
/** Well-known dev server ports to prioritize */
export declare const KNOWN_DEV_PORTS: number[];
/**
 * Scans a string of terminal output for localhost port patterns.
 * Returns an array of detected port numbers (deduplicated).
 */
export declare function detectPorts(terminalOutput: string): number[];
/**
 * Checks if a port number looks like a dev server port.
 */
export declare function isLikelyDevServerPort(port: number): boolean;
//# sourceMappingURL=portDetector.d.ts.map