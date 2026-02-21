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
exports.TerminalRecorder = void 0;
const vscode = __importStar(require("vscode"));
const logger_1 = require("../utils/logger");
const portDetector_1 = require("../utils/portDetector");
const events_1 = require("events");
/**
 * Records terminal output, input, lifecycle events, and detects dev server ports.
 * Emits 'port_detected' events for BrowserProxyRecorder to consume.
 *
 * Note: VS Code's `window.onDidWriteTerminalData` is a proposed API.
 * We use `Terminal.shellIntegration` and `onDidStartTerminalShellExecution`
 * where available, and fall back to terminal lifecycle events otherwise.
 * For full terminal output capture we use the `onDidWriteTerminalData`
 * proposed API which requires `"enabledApiProposals": ["terminalDataWriteEvent"]`
 * in package.json — or we gracefully degrade.
 */
class TerminalRecorder extends events_1.EventEmitter {
    constructor(storage) {
        super();
        this.disposables = [];
        this.detectedPorts = new Set();
        this.storage = storage;
    }
    start() {
        if (this.disposables.length > 0) {
            return;
        }
        // Try proposed API first, but wrap in try/catch because
        // VS Code 1.109+ throws if the API isn't declared in enabledApiProposals
        let usingProposedApi = false;
        try {
            const windowAny = vscode.window;
            if (typeof windowAny.onDidWriteTerminalData === 'function') {
                this.disposables.push(windowAny.onDidWriteTerminalData((event) => {
                    try {
                        const data = event.data;
                        this.storage.store('terminal_output', {
                            terminalName: event.terminal.name,
                            data: data,
                        });
                        this.storage.storeTerminalOutput({
                            terminalName: event.terminal.name,
                            terminalPid: 0,
                            content: data,
                            direction: 'output',
                        });
                        // Port detection
                        const ports = (0, portDetector_1.detectPorts)(data);
                        for (const port of ports) {
                            if (!this.detectedPorts.has(port)) {
                                this.detectedPorts.add(port);
                                this.storage.store('port_detected', { port });
                                this.emit('port_detected', port);
                                logger_1.logger.info('TerminalRecorder', `Dev server port detected: ${port}`);
                            }
                        }
                    }
                    catch (err) {
                        logger_1.logger.error('TerminalRecorder', 'Error recording terminal output', err);
                    }
                }));
                usingProposedApi = true;
                logger_1.logger.info('TerminalRecorder', 'Using onDidWriteTerminalData (proposed API)');
            }
        }
        catch {
            // Proposed API not available or not declared — this is normal
        }
        if (!usingProposedApi) {
            // Fallback: use shell execution events (VS Code 1.93+ stable API)
            try {
                const windowAny = vscode.window;
                if (typeof windowAny.onDidEndTerminalShellExecution === 'function') {
                    this.disposables.push(windowAny.onDidEndTerminalShellExecution((event) => {
                        try {
                            this.storage.store('terminal_shell_execution', {
                                terminalName: event.terminal.name,
                                commandLine: event.execution?.commandLine?.value ?? '',
                                exitCode: event.exitCode,
                            });
                        }
                        catch (err) {
                            logger_1.logger.error('TerminalRecorder', 'Error recording shell execution', err);
                        }
                    }));
                    logger_1.logger.info('TerminalRecorder', 'Using onDidEndTerminalShellExecution (stable API)');
                }
            }
            catch {
                // Shell execution API also not available
            }
            logger_1.logger.warn('TerminalRecorder', 'Using fallback terminal recording (no raw output capture)');
        }
        // Terminal created
        this.disposables.push(vscode.window.onDidOpenTerminal(terminal => {
            try {
                this.storage.store('terminal_created', {
                    name: terminal.name,
                });
            }
            catch (err) {
                logger_1.logger.error('TerminalRecorder', 'Error recording terminal create', err);
            }
        }));
        // Terminal closed
        this.disposables.push(vscode.window.onDidCloseTerminal(terminal => {
            try {
                this.storage.store('terminal_closed', {
                    name: terminal.name,
                    exitStatus: terminal.exitStatus?.code,
                });
            }
            catch (err) {
                logger_1.logger.error('TerminalRecorder', 'Error recording terminal close', err);
            }
        }));
        // Terminal active change
        this.disposables.push(vscode.window.onDidChangeActiveTerminal(terminal => {
            try {
                this.storage.store('terminal_active_change', {
                    name: terminal?.name ?? null,
                });
            }
            catch (err) {
                logger_1.logger.error('TerminalRecorder', 'Error recording terminal active change', err);
            }
        }));
        logger_1.logger.info('TerminalRecorder', 'Started');
    }
    /** Get all ports detected so far */
    getDetectedPorts() {
        return Array.from(this.detectedPorts);
    }
    stop() {
        this.disposables.forEach(d => d.dispose());
        this.disposables = [];
        this.detectedPorts.clear();
        logger_1.logger.info('TerminalRecorder', 'Stopped');
    }
    dispose() {
        this.stop();
        this.removeAllListeners();
    }
}
exports.TerminalRecorder = TerminalRecorder;
//# sourceMappingURL=TerminalRecorder.js.map