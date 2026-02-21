"use strict";
/**
 * Detects localhost ports from terminal output strings.
 * Scans for common dev server URL patterns.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.KNOWN_DEV_PORTS = void 0;
exports.detectPorts = detectPorts;
exports.isLikelyDevServerPort = isLikelyDevServerPort;
/** Common patterns that indicate a dev server running on a port */
const PORT_PATTERNS = [
    /localhost:(\d{4,5})/i,
    /127\.0\.0\.1:(\d{4,5})/i,
    /Local:\s+https?:\/\/localhost:(\d{4,5})/i,
    /running on port\s+(\d{4,5})/i,
    /listening on.*:(\d{4,5})/i,
    /➜\s+Local:.*:(\d{4,5})/i,
    /on port\s+(\d{4,5})/i,
    /started.*:(\d{4,5})/i,
    /ready on\s+https?:\/\/localhost:(\d{4,5})/i,
];
/** Well-known dev server ports to prioritize */
exports.KNOWN_DEV_PORTS = [3000, 3001, 4200, 5173, 5174, 8080, 8000, 8888];
/**
 * Scans a string of terminal output for localhost port patterns.
 * Returns an array of detected port numbers (deduplicated).
 */
function detectPorts(terminalOutput) {
    const ports = new Set();
    for (const pattern of PORT_PATTERNS) {
        // Use global matching by creating a new regex with the 'g' flag
        const globalPattern = new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : pattern.flags + 'g');
        let match;
        while ((match = globalPattern.exec(terminalOutput)) !== null) {
            const port = parseInt(match[1], 10);
            if (port >= 1024 && port <= 65535) {
                ports.add(port);
            }
        }
    }
    return Array.from(ports);
}
/**
 * Checks if a port number looks like a dev server port.
 */
function isLikelyDevServerPort(port) {
    return exports.KNOWN_DEV_PORTS.includes(port) || (port >= 3000 && port <= 9999);
}
//# sourceMappingURL=portDetector.js.map