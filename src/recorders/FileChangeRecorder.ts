import * as vscode from 'vscode';
import { StorageManager } from '../storage/StorageManager';
import { logger } from '../utils/logger';

/**
 * Records file lifecycle events: save (with snapshot), create, delete, rename, open, close.
 * File saves include a full content snapshot stored in the file_snapshots table.
 */
export class FileChangeRecorder {
    private disposables: vscode.Disposable[] = [];
    private storage: StorageManager;

    constructor(storage: StorageManager) {
        this.storage = storage;
    }

    start(): void {
        if (this.disposables.length > 0) { return; }

        // File saves — full content snapshot
        this.disposables.push(
            vscode.workspace.onDidSaveTextDocument(doc => {
                try {
                    if (doc.uri.scheme !== 'file') { return; }
                    const content = doc.getText();
                    this.storage.store('file_save', {
                        path: doc.fileName,
                        languageId: doc.languageId,
                        lineCount: doc.lineCount,
                        charCount: content.length,
                    });
                    // Store full content snapshot separately
                    this.storage.storeFileSnapshot({
                        filePath: doc.fileName,
                        content: content,
                        languageId: doc.languageId,
                        lineCount: doc.lineCount,
                        charCount: content.length,
                    });
                } catch (err) {
                    logger.error('FileChangeRecorder', 'Error recording file save', err);
                }
            })
        );

        // File opened in editor
        this.disposables.push(
            vscode.workspace.onDidOpenTextDocument(doc => {
                try {
                    if (doc.uri.scheme !== 'file') { return; }
                    this.storage.store('file_open', {
                        path: doc.fileName,
                        languageId: doc.languageId,
                        lineCount: doc.lineCount,
                    });
                } catch (err) {
                    logger.error('FileChangeRecorder', 'Error recording file open', err);
                }
            })
        );

        // File closed
        this.disposables.push(
            vscode.workspace.onDidCloseTextDocument(doc => {
                try {
                    if (doc.uri.scheme !== 'file') { return; }
                    this.storage.store('file_close', {
                        path: doc.fileName,
                        languageId: doc.languageId,
                    });
                } catch (err) {
                    logger.error('FileChangeRecorder', 'Error recording file close', err);
                }
            })
        );

        // File system watcher — external changes, creates, deletes
        const watcher = vscode.workspace.createFileSystemWatcher('**/*');

        this.disposables.push(
            watcher.onDidCreate(uri => {
                try {
                    this.storage.store('file_created', { path: uri.fsPath });
                } catch (err) {
                    logger.error('FileChangeRecorder', 'Error recording file create', err);
                }
            })
        );

        this.disposables.push(
            watcher.onDidDelete(uri => {
                try {
                    this.storage.store('file_deleted', { path: uri.fsPath });
                } catch (err) {
                    logger.error('FileChangeRecorder', 'Error recording file delete', err);
                }
            })
        );

        this.disposables.push(
            watcher.onDidChange(uri => {
                try {
                    this.storage.store('file_changed_external', { path: uri.fsPath });
                } catch (err) {
                    logger.error('FileChangeRecorder', 'Error recording external file change', err);
                }
            })
        );

        this.disposables.push(watcher);

        // File rename events
        this.disposables.push(
            vscode.workspace.onDidRenameFiles(event => {
                try {
                    for (const file of event.files) {
                        this.storage.store('file_renamed', {
                            oldPath: file.oldUri.fsPath,
                            newPath: file.newUri.fsPath,
                        });
                    }
                } catch (err) {
                    logger.error('FileChangeRecorder', 'Error recording file rename', err);
                }
            })
        );

        logger.info('FileChangeRecorder', 'Started');
    }

    stop(): void {
        this.disposables.forEach(d => d.dispose());
        this.disposables = [];
        logger.info('FileChangeRecorder', 'Stopped');
    }

    dispose(): void {
        this.stop();
    }
}
