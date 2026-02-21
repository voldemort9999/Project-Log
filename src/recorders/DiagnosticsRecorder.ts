import * as vscode from 'vscode';
import { StorageManager } from '../storage/StorageManager';
import { logger } from '../utils/logger';

/**
 * Records diagnostics changes — errors, warnings, hints from all language servers/linters.
 */
export class DiagnosticsRecorder {
    private disposable: vscode.Disposable | null = null;
    private storage: StorageManager;

    constructor(storage: StorageManager) {
        this.storage = storage;
    }

    start(): void {
        if (this.disposable) { return; }

        this.disposable = vscode.languages.onDidChangeDiagnostics(event => {
            try {
                for (const uri of event.uris) {
                    if (uri.scheme !== 'file') { continue; }

                    const diags = vscode.languages.getDiagnostics(uri);
                    this.storage.store('diagnostics_change', {
                        file: uri.fsPath,
                        errors: diags.filter(d => d.severity === vscode.DiagnosticSeverity.Error).length,
                        warnings: diags.filter(d => d.severity === vscode.DiagnosticSeverity.Warning).length,
                        infos: diags.filter(d => d.severity === vscode.DiagnosticSeverity.Information).length,
                        hints: diags.filter(d => d.severity === vscode.DiagnosticSeverity.Hint).length,
                        total: diags.length,
                        diagnostics: diags.slice(0, 50).map(d => ({
                            severity: d.severity,
                            message: d.message,
                            code: typeof d.code === 'object' ? d.code.value : d.code,
                            source: d.source,
                            line: d.range.start.line,
                            col: d.range.start.character,
                            endLine: d.range.end.line,
                            endCol: d.range.end.character,
                        })),
                    });
                }
            } catch (err) {
                logger.error('DiagnosticsRecorder', 'Error recording diagnostics', err);
            }
        });

        logger.info('DiagnosticsRecorder', 'Started');
    }

    stop(): void {
        this.disposable?.dispose();
        this.disposable = null;
        logger.info('DiagnosticsRecorder', 'Stopped');
    }

    dispose(): void {
        this.stop();
    }
}
