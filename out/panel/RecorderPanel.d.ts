import * as vscode from 'vscode';
import { RecorderController } from '../RecorderController';
/**
 * WebView Panel that opens as an editor tab — the DevRecorder control center.
 * Handles bidirectional messaging between the panel UI and the extension.
 */
export declare class RecorderPanel {
    static readonly viewType = "devrecorder.panel";
    private static instance;
    private panel;
    private controller;
    private extensionUri;
    private disposed;
    private constructor();
    /** Create or reveal the panel */
    static createOrShow(extensionUri: vscode.Uri, controller: RecorderController): RecorderPanel;
    private handleMessage;
    private browseFolder;
    private sendStats;
    private sendState;
    private sendLog;
    private postMessage;
    private getHtml;
}
//# sourceMappingURL=RecorderPanel.d.ts.map