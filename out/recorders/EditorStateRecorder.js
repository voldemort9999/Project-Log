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
exports.EditorStateRecorder = void 0;
const vscode = __importStar(require("vscode"));
const logger_1 = require("../utils/logger");
/**
 * Records the active editor state: active file, language, view column.
 * Polls every 5 seconds for periodic state as well as reacting to events.
 */
class EditorStateRecorder {
    constructor(storage) {
        this.disposables = [];
        this.pollInterval = null;
        this.storage = storage;
    }
    start() {
        if (this.disposables.length > 0) {
            return;
        }
        // Active editor changes
        this.disposables.push(vscode.window.onDidChangeActiveTextEditor(editor => {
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
            }
            catch (err) {
                logger_1.logger.error('EditorStateRecorder', 'Error recording editor change', err);
            }
        }));
        // Editor column layout changes
        this.disposables.push(vscode.window.onDidChangeVisibleTextEditors(editors => {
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
            }
            catch (err) {
                logger_1.logger.error('EditorStateRecorder', 'Error recording visible editors change', err);
            }
        }));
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
            }
            catch (err) {
                logger_1.logger.error('EditorStateRecorder', 'Error in state poll', err);
            }
        }, 5000);
        logger_1.logger.info('EditorStateRecorder', 'Started');
    }
    stop() {
        this.disposables.forEach(d => d.dispose());
        this.disposables = [];
        if (this.pollInterval) {
            clearInterval(this.pollInterval);
            this.pollInterval = null;
        }
        logger_1.logger.info('EditorStateRecorder', 'Stopped');
    }
    dispose() {
        this.stop();
    }
}
exports.EditorStateRecorder = EditorStateRecorder;
//# sourceMappingURL=EditorStateRecorder.js.map