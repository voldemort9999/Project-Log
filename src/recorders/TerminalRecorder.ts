import * as vscode from 'vscode';
import { StorageManager } from '../storage/StorageManager';
import { logger } from '../utils/logger';
import { detectPorts } from '../utils/portDetector';
import { EventEmitter } from 'events';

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
export class TerminalRecorder extends EventEmitter {
    private disposables: vscode.Disposable[] = [];
    private storage: StorageManager;
    private detectedPorts = new Set<number>();

    constructor(storage: StorageManager) {
        super();
        this.storage = storage;
    }

    start(): void {
        if (this.disposables.length > 0) { return; }

        // Try proposed API first, but wrap in try/catch because
        // VS Code 1.109+ throws if the API isn't declared in enabledApiProposals
        let usingProposedApi = false;
        try {
            const windowAny = vscode.window as any;
            if (typeof windowAny.onDidWriteTerminalData === 'function') {
                this.disposables.push(
                    windowAny.onDidWriteTerminalData((event: any) => {
                        try {
                            const data: string = event.data;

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
                            const ports = detectPorts(data);
                            for (const port of ports) {
                                if (!this.detectedPorts.has(port)) {
                                    this.detectedPorts.add(port);
                                    this.storage.store('port_detected', { port });
                                    this.emit('port_detected', port);
                                    logger.info('TerminalRecorder', `Dev server port detected: ${port}`);
                                }
                            }
                        } catch (err) {
                            logger.error('TerminalRecorder', 'Error recording terminal output', err);
                        }
                    })
                );
                usingProposedApi = true;
                logger.info('TerminalRecorder', 'Using onDidWriteTerminalData (proposed API)');
            }
        } catch {
            // Proposed API not available or not declared — this is normal
        }

        if (!usingProposedApi) {
            // Fallback: use shell execution events (VS Code 1.93+ stable API)
            try {
                const windowAny = vscode.window as any;
                if (typeof windowAny.onDidEndTerminalShellExecution === 'function') {
                    this.disposables.push(
                        windowAny.onDidEndTerminalShellExecution((event: any) => {
                            try {
                                this.storage.store('terminal_shell_execution', {
                                    terminalName: event.terminal.name,
                                    commandLine: event.execution?.commandLine?.value ?? '',
                                    exitCode: event.exitCode,
                                });
                            } catch (err) {
                                logger.error('TerminalRecorder', 'Error recording shell execution', err);
                            }
                        })
                    );
                    logger.info('TerminalRecorder', 'Using onDidEndTerminalShellExecution (stable API)');
                }
            } catch {
                // Shell execution API also not available
            }
            logger.warn('TerminalRecorder', 'Using fallback terminal recording (no raw output capture)');
        }

        // Terminal created
        this.disposables.push(
            vscode.window.onDidOpenTerminal(terminal => {
                try {
                    this.storage.store('terminal_created', {
                        name: terminal.name,
                    });
                } catch (err) {
                    logger.error('TerminalRecorder', 'Error recording terminal create', err);
                }
            })
        );

        // Terminal closed
        this.disposables.push(
            vscode.window.onDidCloseTerminal(terminal => {
                try {
                    this.storage.store('terminal_closed', {
                        name: terminal.name,
                        exitStatus: terminal.exitStatus?.code,
                    });
                } catch (err) {
                    logger.error('TerminalRecorder', 'Error recording terminal close', err);
                }
            })
        );

        // Terminal active change
        this.disposables.push(
            vscode.window.onDidChangeActiveTerminal(terminal => {
                try {
                    this.storage.store('terminal_active_change', {
                        name: terminal?.name ?? null,
                    });
                } catch (err) {
                    logger.error('TerminalRecorder', 'Error recording terminal active change', err);
                }
            })
        );

        logger.info('TerminalRecorder', 'Started');
    }

    /** Get all ports detected so far */
    getDetectedPorts(): number[] {
        return Array.from(this.detectedPorts);
    }

    stop(): void {
        this.disposables.forEach(d => d.dispose());
        this.disposables = [];
        this.detectedPorts.clear();
        logger.info('TerminalRecorder', 'Stopped');
    }

    dispose(): void {
        this.stop();
        this.removeAllListeners();
    }
}
