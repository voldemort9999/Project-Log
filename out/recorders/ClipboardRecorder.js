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
exports.ClipboardRecorder = void 0;
const vscode = __importStar(require("vscode"));
const logger_1 = require("../utils/logger");
/**
 * Records clipboard paste events.
 * Detects pastes by monitoring large single-block text insertions in onDidChangeTextDocument.
 * Also reads clipboard content via vscode.env.clipboard.readText() for verification.
 */
class ClipboardRecorder {
    constructor(storage) {
        this.disposable = null;
        this.lastClipboardContent = '';
        this.storage = storage;
    }
    start() {
        if (this.disposable) {
            return;
        }
        this.disposable = vscode.workspace.onDidChangeTextDocument(async (event) => {
            try {
                if (event.document.uri.scheme !== 'file') {
                    return;
                }
                if (event.contentChanges.length === 0) {
                    return;
                }
                for (const change of event.contentChanges) {
                    // Heuristic: a paste is a large text insertion (> 1 character)
                    // with no range replacement (rangeLength === 0 means pure insert)
                    // or text that contains newlines (multi-line paste)
                    const isPaste = change.text.length > 1 && (change.text.includes('\n') ||
                        change.text.length > 20);
                    if (isPaste) {
                        // Read clipboard to confirm
                        let clipboardContent = '';
                        try {
                            clipboardContent = await vscode.env.clipboard.readText();
                        }
                        catch {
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
            }
            catch (err) {
                logger_1.logger.error('ClipboardRecorder', 'Error recording clipboard event', err);
            }
        });
        logger_1.logger.info('ClipboardRecorder', 'Started');
    }
    stop() {
        this.disposable?.dispose();
        this.disposable = null;
        logger_1.logger.info('ClipboardRecorder', 'Stopped');
    }
    dispose() {
        this.stop();
    }
}
exports.ClipboardRecorder = ClipboardRecorder;
//# sourceMappingURL=ClipboardRecorder.js.map