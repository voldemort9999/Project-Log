import * as vscode from 'vscode';
import * as WebSocket from 'ws';
import { ProxyServer } from '../proxy/ProxyServer';
import { StorageManager } from '../storage/StorageManager';
import { logger } from '../utils/logger';

/**
 * Orchestrates the browser recording proxy system:
 * - Listens for port_detected events from TerminalRecorder
 * - Starts HTTP proxy servers per detected port
 * - Runs a WebSocket server to receive browser events from injected script
 * - Opens VS Code Simple Browser pointed at the proxy
 */
export class BrowserProxyRecorder {
    private storage: StorageManager;
    private proxyServers: Map<number, ProxyServer> = new Map();
    private wss: WebSocket.Server | null = null;
    private wsPort = 9999;
    private autoDetect = true;
    private watchPorts: number[] = [3000, 5173, 8080, 4200, 8000];
    private running = false;

    constructor(storage: StorageManager) {
        this.storage = storage;
    }

    /** Configure proxy settings */
    configure(settings: { autoDetect?: boolean; watchPorts?: number[]; wsPort?: number }): void {
        if (settings.autoDetect !== undefined) { this.autoDetect = settings.autoDetect; }
        if (settings.watchPorts) { this.watchPorts = settings.watchPorts; }
        if (settings.wsPort) { this.wsPort = settings.wsPort; }
    }

    start(): void {
        if (this.running) { return; }
        this.running = true;
        this.startWebSocketServer();
        logger.info('BrowserProxyRecorder', 'Started — WebSocket server ready');
    }

    /** Called when TerminalRecorder detects a new port */
    async onPortDetected(port: number): Promise<void> {
        if (!this.running) { return; }
        if (this.proxyServers.has(port)) { return; } // Already proxied

        const session = this.storage.getSession();
        if (!session) { return; }

        const proxyPort = port + 1;

        // Check if proxyPort is already in use by another proxy
        for (const [, server] of this.proxyServers) {
            if (server.getProxyPort() === proxyPort) {
                logger.warn('BrowserProxyRecorder', `Proxy port ${proxyPort} already in use`);
                return;
            }
        }

        try {
            const proxy = new ProxyServer(port, proxyPort, session.id, this.wsPort);
            await proxy.start();
            this.proxyServers.set(port, proxy);

            this.storage.store('proxy_started', {
                targetPort: port,
                proxyPort: proxy.getProxyPort(),
            });

            // Show notification
            vscode.window.showInformationMessage(
                `DevRecorder: Dev server detected on port ${port}. Proxy started on ${proxy.getProxyPort()}. Opening in VS Code Simple Browser for recording.`
            );

            // Open VS Code Simple Browser
            try {
                await vscode.commands.executeCommand(
                    'simpleBrowser.show',
                    vscode.Uri.parse(`http://localhost:${proxy.getProxyPort()}`)
                );
            } catch (err) {
                logger.warn('BrowserProxyRecorder', 'Could not open Simple Browser: ' + String(err));
            }

            logger.info('BrowserProxyRecorder', `Proxy started: ${port} → ${proxy.getProxyPort()}`);
        } catch (err) {
            logger.error('BrowserProxyRecorder', `Failed to start proxy for port ${port}`, err);
        }
    }

    private startWebSocketServer(): void {
        try {
            this.wss = new WebSocket.Server({ port: this.wsPort });

            this.wss.on('connection', (ws) => {
                logger.info('BrowserProxyRecorder', 'Browser connected via WebSocket');

                ws.on('message', (raw: WebSocket.RawData) => {
                    try {
                        const event = JSON.parse(raw.toString());
                        this.storage.storeBrowserEvent({
                            timestamp: event.ts || Date.now(),
                            pageUrl: event.data?.url || '',
                            eventType: event.type || 'unknown',
                            payload: event.data || {},
                        });
                    } catch (err) {
                        logger.error('BrowserProxyRecorder', 'Error parsing browser event', err);
                    }
                });

                ws.on('error', (err) => {
                    logger.error('BrowserProxyRecorder', 'WebSocket client error', err);
                });
            });

            this.wss.on('error', (err: NodeJS.ErrnoException) => {
                if (err.code === 'EADDRINUSE') {
                    logger.warn('BrowserProxyRecorder', `WebSocket port ${this.wsPort} in use, trying ${this.wsPort + 1}`);
                    this.wsPort++;
                    this.wss?.close();
                    this.startWebSocketServer();
                } else {
                    logger.error('BrowserProxyRecorder', 'WebSocket server error', err);
                }
            });

            logger.info('BrowserProxyRecorder', `WebSocket server listening on port ${this.wsPort}`);
        } catch (err) {
            logger.error('BrowserProxyRecorder', 'Failed to start WebSocket server', err);
        }
    }

    stop(): void {
        this.running = false;

        // Stop all proxy servers
        for (const [port, proxy] of this.proxyServers) {
            proxy.stop();
            logger.info('BrowserProxyRecorder', `Proxy for port ${port} stopped`);
        }
        this.proxyServers.clear();

        // Stop WebSocket server
        if (this.wss) {
            this.wss.close();
            this.wss = null;
        }

        logger.info('BrowserProxyRecorder', 'Stopped');
    }

    dispose(): void {
        this.stop();
    }
}
