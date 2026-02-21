import * as vscode from 'vscode';
import { StorageManager } from '../storage/StorageManager';
import { logger } from '../utils/logger';

/**
 * Records the active editor state: active file, language, view column.
 * Polls every 5 seconds for periodic state as well as reacting to events.
 */
export class EditorStateRecorder {
    private disposables: vscode.Disposable[] = [];
    private storage: StorageManager;
    private pollInterval: ReturnType<typeof setInterval> | null = null;

    constructor(storage: StorageManager) {
        this.storage = storage;
    }

    start(): void {
        if (this.disposables.length > 0) { return; }

        // Active editor changes
        this.disposables.push(
            vscode.window.onDidChangeActiveTextEditor(editor => {
                try {
                    if (editor && editor.document.uri.scheme === 'file') {
                        this.storage.store('active_editor_change', {
                            path: editor.document.fileName,
                            languageId: editor.document.languageId,
                            lineCount: editor.document.lineCount,
                            isDirty: editor.document.isDirty,
                            viewColumn: editor.viewColumn,
                        });
                    }
                } catch (err) {
                    logger.error('EditorStateRecorder', 'Error recording editor change', err);
                }
            })
        );

        // Editor column layout changes
        this.disposables.push(
            vscode.window.onDidChangeVisibleTextEditors(editors => {
                try {
                    this.storage.store('visible_editors_change', {
                        editors: editors
                            .filter(e => e.document.uri.scheme === 'file')
                            .map(e => ({
                                path: e.document.fileName,
                                languageId: e.document.languageId,
                                viewColumn: e.viewColumn,
                            })),
                    });
                } catch (err) {
                    logger.error('EditorStateRecorder', 'Error recording visible editors change', err);
                }
            })
        );

        // Poll every 5 seconds for state heartbeat
        this.pollInterval = setInterval(() => {
            try {
                const editor = vscode.window.activeTextEditor;
                if (editor && editor.document.uri.scheme === 'file') {
                    this.storage.store('editor_state_poll', {
                        path: editor.document.fileName,
                        languageId: editor.document.languageId,
                        lineCount: editor.document.lineCount,
                        isDirty: editor.document.isDirty,
                        cursorLine: editor.selection.active.line,
                        cursorCol: editor.selection.active.character,
                    });
                }
            } catch (err) {
                logger.error('EditorStateRecorder', 'Error in state poll', err);
            }
        }, 5000);

        logger.info('EditorStateRecorder', 'Started');
    }

    stop(): void {
        this.disposables.forEach(d => d.dispose());
        this.disposables = [];
        if (this.pollInterval) {
            clearInterval(this.pollInterval);
            this.pollInterval = null;
        }
        logger.info('EditorStateRecorder', 'Stopped');
    }

    dispose(): void {
        this.stop();
    }
}
