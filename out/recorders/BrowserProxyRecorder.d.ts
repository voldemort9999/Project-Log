import { StorageManager } from '../storage/StorageManager';
/**
 * Orchestrates the browser recording proxy system:
 * - Listens for port_detected events from TerminalRecorder
 * - Starts HTTP proxy servers per detected port
 * - Runs a WebSocket server to receive browser events from injected script
 * - Opens VS Code Simple Browser pointed at the proxy
 */
export declare class BrowserProxyRecorder {
    private storage;
    private proxyServers;
    private wss;
    private wsPort;
    private autoDetect;
    private watchPorts;
    private running;
    constructor(storage: StorageManager);
    /** Configure proxy settings */
    configure(settings: {
        autoDetect?: boolean;
        watchPorts?: number[];
        wsPort?: number;
    }): void;
    start(): void;
    /** Called when TerminalRecorder detects a new port */
    onPortDetected(port: number): Promise<void>;
    private startWebSocketServer;
    stop(): void;
    dispose(): void;
}
//# sourceMappingURL=BrowserProxyRecorder.d.ts.map