import { StorageManager } from '../storage/StorageManager';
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
export declare class TerminalRecorder extends EventEmitter {
    private disposables;
    private storage;
    private detectedPorts;
    constructor(storage: StorageManager);
    start(): void;
    /** Get all ports detected so far */
    getDetectedPorts(): number[];
    stop(): void;
    dispose(): void;
}
//# sourceMappingURL=TerminalRecorder.d.ts.map