import * as vscode from 'vscode';
import { StorageManager } from '../storage/StorageManager';
import { logger } from '../utils/logger';

/**
 * Records clipboard paste events.
 * Detects pastes by monitoring large single-block text insertions in onDidChangeTextDocument.
 * Also reads clipboard content via vscode.env.clipboard.readText() for verification.
 */
export class ClipboardRecorder {
    private disposable: vscode.Disposable | null = null;
    private storage: StorageManager;
    private lastClipboardContent = '';

    constructor(storage: StorageManager) {
        this.storage = storage;
    }

    start(): void {
        if (this.disposable) { return; }

        this.disposable = vscode.workspace.onDidChangeTextDocument(async event => {
            try {
                if (event.document.uri.scheme !== 'file') { return; }
                if (event.contentChanges.length === 0) { return; }

                for (const change of event.contentChanges) {
                    // Heuristic: a paste is a large text insertion (> 1 character)
                    // with no range replacement (rangeLength === 0 means pure insert)
                    // or text that contains newlines (multi-line paste)
                    const isPaste = change.text.length > 1 && (
                        change.text.includes('\n') ||
                        change.text.length > 20
                    );

                    if (isPaste) {
                        // Read clipboard to confirm
                        let clipboardContent = '';
                        try {
                            clipboardContent = await vscode.env.clipboard.readText();
                        } catch {
                            // Clipboard read can fail in some contexts
                        }

                        // If the pasted text matches clipboard, it's definitely a paste
                        const confirmed = clipboardContent === change.text;

                        this.storage.store('clipboard_paste', {
                            file: event.document.fileName,
                            text: change.text,
                            length: change.text.length,
                            line: change.range.start.line,
                            col: change.range.start.character,
                            confirmed: confirmed,
                        });

                        if (clipboardContent) {
                            this.lastClipboardContent = clipboardContent;
                        }
                    }
                }
            } catch (err) {
                logger.error('ClipboardRecorder', 'Error recording clipboard event', err);
            }
        });

        logger.info('ClipboardRecorder', 'Started');
    }

    stop(): void {
        this.disposable?.dispose();
        this.disposable = null;
        logger.info('ClipboardRecorder', 'Stopped');
    }

    dispose(): void {
        this.stop();
    }
}
