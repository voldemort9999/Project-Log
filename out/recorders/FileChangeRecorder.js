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
exports.FileChangeRecorder = void 0;
const vscode = __importStar(require("vscode"));
const logger_1 = require("../utils/logger");
/**
 * Records file lifecycle events: save (with snapshot), create, delete, rename, open, close.
 * File saves include a full content snapshot stored in the file_snapshots table.
 */
class FileChangeRecorder {
    constructor(storage) {
        this.disposables = [];
        this.storage = storage;
    }
    start() {
        if (this.disposables.length > 0) {
            return;
        }
        // File saves — full content snapshot
        this.disposables.push(vscode.workspace.onDidSaveTextDocument(doc => {
            try {
                if (doc.uri.scheme !== 'file') {
                    return;
                }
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
            }
            catch (err) {
                logger_1.logger.error('FileChangeRecorder', 'Error recording file save', err);
            }
        }));
        // File opened in editor
        this.disposables.push(vscode.workspace.onDidOpenTextDocument(doc => {
            try {
                if (doc.uri.scheme !== 'file') {
                    return;
                }
                this.storage.store('file_open', {
                    path: doc.fileName,
                    languageId: doc.languageId,
                    lineCount: doc.lineCount,
                });
            }
            catch (err) {
                logger_1.logger.error('FileChangeRecorder', 'Error recording file open', err);
            }
        }));
        // File closed
        this.disposables.push(vscode.workspace.onDidCloseTextDocument(doc => {
            try {
                if (doc.uri.scheme !== 'file') {
                    return;
                }
                this.storage.store('file_close', {
                    path: doc.fileName,
                    languageId: doc.languageId,
                });
            }
            catch (err) {
                logger_1.logger.error('FileChangeRecorder', 'Error recording file close', err);
            }
        }));
        // File system watcher — external changes, creates, deletes
        const watcher = vscode.workspace.createFileSystemWatcher('**/*');
        this.disposables.push(watcher.onDidCreate(uri => {
            try {
                this.storage.store('file_created', { path: uri.fsPath });
            }
            catch (err) {
                logger_1.logger.error('FileChangeRecorder', 'Error recording file create', err);
            }
        }));
        this.disposables.push(watcher.onDidDelete(uri => {
            try {
                this.storage.store('file_deleted', { path: uri.fsPath });
            }
            catch (err) {
                logger_1.logger.error('FileChangeRecorder', 'Error recording file delete', err);
            }
        }));
        this.disposables.push(watcher.onDidChange(uri => {
            try {
                this.storage.store('file_changed_external', { path: uri.fsPath });
            }
            catch (err) {
                logger_1.logger.error('FileChangeRecorder', 'Error recording external file change', err);
            }
        }));
        this.disposables.push(watcher);
        // File rename events
        this.disposables.push(vscode.workspace.onDidRenameFiles(event => {
            try {
                for (const file of event.files) {
                    this.storage.store('file_renamed', {
                        oldPath: file.oldUri.fsPath,
                        newPath: file.newUri.fsPath,
                    });
                }
            }
            catch (err) {
                logger_1.logger.error('FileChangeRecorder', 'Error recording file rename', err);
            }
        }));
        logger_1.logger.info('FileChangeRecorder', 'Started');
    }
    stop() {
        this.disposables.forEach(d => d.dispose());
        this.disposables = [];
        logger_1.logger.info('FileChangeRecorder', 'Stopped');
    }
    dispose() {
        this.stop();
    }
}
exports.FileChangeRecorder = FileChangeRecorder;
//# sourceMappingURL=FileChangeRecorder.js.map