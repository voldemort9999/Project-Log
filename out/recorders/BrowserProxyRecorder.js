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
exports.BrowserProxyRecorder = void 0;
const vscode = __importStar(require("vscode"));
const WebSocket = __importStar(require("ws"));
const ProxyServer_1 = require("../proxy/ProxyServer");
const logger_1 = require("../utils/logger");
/**
 * Orchestrates the browser recording proxy system:
 * - Listens for port_detected events from TerminalRecorder
 * - Starts HTTP proxy servers per detected port
 * - Runs a WebSocket server to receive browser events from injected script
 * - Opens VS Code Simple Browser pointed at the proxy
 */
class BrowserProxyRecorder {
    constructor(storage) {
        this.proxyServers = new Map();
        this.wss = null;
        this.wsPort = 9999;
        this.autoDetect = true;
        this.watchPorts = [3000, 5173, 8080, 4200, 8000];
        this.running = false;
        this.storage = storage;
    }
    /** Configure proxy settings */
    configure(settings) {
        if (settings.autoDetect !== undefined) {
            this.autoDetect = settings.autoDetect;
        }
        if (settings.watchPorts) {
            this.watchPorts = settings.watchPorts;
        }
        if (settings.wsPort) {
            this.wsPort = settings.wsPort;
        }
    }
    start() {
        if (this.running) {
            return;
        }
        this.running = true;
        this.startWebSocketServer();
        logger_1.logger.info('BrowserProxyRecorder', 'Started — WebSocket server ready');
    }
    /** Called when TerminalRecorder detects a new port */
    async onPortDetected(port) {
        if (!this.running) {
            return;
        }
        if (this.proxyServers.has(port)) {
            return;
        } // Already proxied
        const session = this.storage.getSession();
        if (!session) {
            return;
        }
        const proxyPort = port + 1;
        // Check if proxyPort is already in use by another proxy
        for (const [, server] of this.proxyServers) {
            if (server.getProxyPort() === proxyPort) {
                logger_1.logger.warn('BrowserProxyRecorder', `Proxy port ${proxyPort} already in use`);
                return;
            }
        }
        try {
            const proxy = new ProxyServer_1.ProxyServer(port, proxyPort, session.id, this.wsPort);
            await proxy.start();
            this.proxyServers.set(port, proxy);
            this.storage.store('proxy_started', {
                targetPort: port,
                proxyPort: proxy.getProxyPort(),
            });
            // Show notification
            vscode.window.showInformationMessage(`DevRecorder: Dev server detected on port ${port}. Proxy started on ${proxy.getProxyPort()}. Opening in VS Code Simple Browser for recording.`);
            // Open VS Code Simple Browser
            try {
                await vscode.commands.executeCommand('simpleBrowser.show', vscode.Uri.parse(`http://localhost:${proxy.getProxyPort()}`));
            }
            catch (err) {
                logger_1.logger.warn('BrowserProxyRecorder', 'Could not open Simple Browser: ' + String(err));
            }
            logger_1.logger.info('BrowserProxyRecorder', `Proxy started: ${port} → ${proxy.getProxyPort()}`);
        }
        catch (err) {
            logger_1.logger.error('BrowserProxyRecorder', `Failed to start proxy for port ${port}`, err);
        }
    }
    startWebSocketServer() {
        try {
            this.wss = new WebSocket.Server({ port: this.wsPort });
            this.wss.on('connection', (ws) => {
                logger_1.logger.info('BrowserProxyRecorder', 'Browser connected via WebSocket');
                ws.on('message', (raw) => {
                    try {
                        const event = JSON.parse(raw.toString());
                        this.storage.storeBrowserEvent({
                            timestamp: event.ts || Date.now(),
                            pageUrl: event.data?.url || '',
                            eventType: event.type || 'unknown',
                            payload: event.data || {},
                        });
                    }
                    catch (err) {
                        logger_1.logger.error('BrowserProxyRecorder', 'Error parsing browser event', err);
                    }
                });
                ws.on('error', (err) => {
                    logger_1.logger.error('BrowserProxyRecorder', 'WebSocket client error', err);
                });
            });
            this.wss.on('error', (err) => {
                if (err.code === 'EADDRINUSE') {
                    logger_1.logger.warn('BrowserProxyRecorder', `WebSocket port ${this.wsPort} in use, trying ${this.wsPort + 1}`);
                    this.wsPort++;
                    this.wss?.close();
                    this.startWebSocketServer();
                }
                else {
                    logger_1.logger.error('BrowserProxyRecorder', 'WebSocket server error', err);
                }
            });
            logger_1.logger.info('BrowserProxyRecorder', `WebSocket server listening on port ${this.wsPort}`);
        }
        catch (err) {
            logger_1.logger.error('BrowserProxyRecorder', 'Failed to start WebSocket server', err);
        }
    }
    stop() {
        this.running = false;
        // Stop all proxy servers
        for (const [port, proxy] of this.proxyServers) {
            proxy.stop();
            logger_1.logger.info('BrowserProxyRecorder', `Proxy for port ${port} stopped`);
        }
        this.proxyServers.clear();
        // Stop WebSocket server
        if (this.wss) {
            this.wss.close();
            this.wss = null;
        }
        logger_1.logger.info('BrowserProxyRecorder', 'Stopped');
    }
    dispose() {
        this.stop();
    }
}
exports.BrowserProxyRecorder = BrowserProxyRecorder;
//# sourceMappingURL=BrowserProxyRecorder.js.map