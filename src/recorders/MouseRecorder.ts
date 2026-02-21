import * as vscode from 'vscode';
import { StorageManager } from '../storage/StorageManager';
import { logger } from '../utils/logger';

/**
 * Records cursor movements, selections, scroll positions, and editor switches.
 * VS Code does NOT expose raw pixel mouse coordinates — cursor/selection serve as proxy.
 * Throttled to max 10 events per second to avoid DB bloat.
 */
export class MouseRecorder {
    private disposables: vscode.Disposable[] = [];
    private storage: StorageManager;
    private lastCursorEvent = 0;
    private lastScrollEvent = 0;
    private readonly THROTTLE_MS = 100; // max 10 per second

    constructor(storage: StorageManager) {
        this.storage = storage;
    }

    start(): void {
        if (this.disposables.length > 0) { return; }

        // Cursor / selection changes
        this.disposables.push(
            vscode.window.onDidChangeTextEditorSelection(event => {
                try {
                    const now = Date.now();
                    if (now - this.lastCursorEvent < this.THROTTLE_MS) { return; }
                    this.lastCursorEvent = now;

                    this.storage.store('cursor_move', {
                        file: event.textEditor.document.fileName,
                        selections: event.textEditor.selections.map(s => ({
                            anchorLine: s.anchor.line,
                            anchorChar: s.anchor.character,
                            activeLine: s.active.line,
                            activeChar: s.active.character,
                            isEmpty: s.isEmpty,
                        })),
                        kind: event.kind, // 1=Keyboard, 2=Mouse, 3=Command
                    });
                } catch (err) {
                    logger.error('MouseRecorder', 'Error recording cursor move', err);
                }
            })
        );

        // Scroll / visible range changes
        this.disposables.push(
            vscode.window.onDidChangeTextEditorVisibleRanges(event => {
                try {
                    const now = Date.now();
                    if (now - this.lastScrollEvent < this.THROTTLE_MS) { return; }
                    this.lastScrollEvent = now;

                    this.storage.store('scroll', {
                        file: event.textEditor.document.fileName,
                        visibleRanges: event.visibleRanges.map(r => ({
                            startLine: r.start.line,
                            endLine: r.end.line,
                        })),
                    });
                } catch (err) {
                    logger.error('MouseRecorder', 'Error recording scroll', err);
                }
            })
        );

        // Active editor switches
        this.disposables.push(
            vscode.window.onDidChangeActiveTextEditor(editor => {
                try {
                    if (editor && editor.document.uri.scheme === 'file') {
                        this.storage.store('editor_switch', {
                            file: editor.document.fileName,
                            languageId: editor.document.languageId,
                            viewColumn: editor.viewColumn,
                        });
                    }
                } catch (err) {
                    logger.error('MouseRecorder', 'Error recording editor switch', err);
                }
            })
        );

        logger.info('MouseRecorder', 'Started');
    }

    stop(): void {
        this.disposables.forEach(d => d.dispose());
        this.disposables = [];
        logger.info('MouseRecorder', 'Stopped');
    }

    dispose(): void {
        this.stop();
    }
}
