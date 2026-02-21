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
exports.KeystrokeRecorder = void 0;
const vscode = __importStar(require("vscode"));
const logger_1 = require("../utils/logger");
/**
 * Records all text document changes — keystrokes, pastes, undo/redo.
 * Uses onDidChangeTextDocument to capture every content change.
 */
class KeystrokeRecorder {
    constructor(storage) {
        this.disposable = null;
        this.storage = storage;
    }
    start() {
        if (this.disposable) {
            return;
        }
        this.disposable = vscode.workspace.onDidChangeTextDocument(event => {
            try {
                // Skip output/readonly documents
                if (event.document.uri.scheme !== 'file') {
                    return;
                }
                if (event.contentChanges.length === 0) {
                    return;
                }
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
            }
            catch (err) {
                logger_1.logger.error('KeystrokeRecorder', 'Error recording keystroke', err);
            }
        });
        logger_1.logger.info('KeystrokeRecorder', 'Started');
    }
    stop() {
        this.disposable?.dispose();
        this.disposable = null;
        logger_1.logger.info('KeystrokeRecorder', 'Stopped');
    }
    dispose() {
        this.stop();
    }
}
exports.KeystrokeRecorder = KeystrokeRecorder;
//# sourceMappingURL=KeystrokeRecorder.js.map