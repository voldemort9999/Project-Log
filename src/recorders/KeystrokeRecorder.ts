import * as vscode from 'vscode';
import { StorageManager } from '../storage/StorageManager';
import { logger } from '../utils/logger';

/**
 * Records all text document changes — keystrokes, pastes, undo/redo.
 * Uses onDidChangeTextDocument to capture every content change.
 */
export class KeystrokeRecorder {
    private disposable: vscode.Disposable | null = null;
    private storage: StorageManager;

    constructor(storage: StorageManager) {
        this.storage = storage;
    }

    start(): void {
        if (this.disposable) { return; }

        this.disposable = vscode.workspace.onDidChangeTextDocument(event => {
            try {
                // Skip output/readonly documents
                if (event.document.uri.scheme !== 'file') { return; }
                if (event.contentChanges.length === 0) { return; }

                for (const change of event.contentChanges) {
                    this.storage.store('keystroke', {
                        file: event.document.fileName,
                        languageId: event.document.languageId,
                        rangeOffset: change.rangeOffset,
                        rangeLength: change.rangeLength,
                        text: change.text,
                        line: change.range.start.line,
                        col: change.range.start.character,
                        endLine: change.range.end.line,
                        endCol: change.range.end.character,
                        reason: event.reason, // 1 = Undo, 2 = Redo, undefined = normal
                    });
                }
            } catch (err) {
                logger.error('KeystrokeRecorder', 'Error recording keystroke', err);
            }
        });

        logger.info('KeystrokeRecorder', 'Started');
    }

    stop(): void {
        this.disposable?.dispose();
        this.disposable = null;
        logger.info('KeystrokeRecorder', 'Stopped');
    }

    dispose(): void {
        this.stop();
    }
}
