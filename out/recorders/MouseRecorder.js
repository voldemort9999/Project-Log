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
exports.MouseRecorder = void 0;
const vscode = __importStar(require("vscode"));
const logger_1 = require("../utils/logger");
/**
 * Records cursor movements, selections, scroll positions, and editor switches.
 * VS Code does NOT expose raw pixel mouse coordinates — cursor/selection serve as proxy.
 * Throttled to max 10 events per second to avoid DB bloat.
 */
class MouseRecorder {
    constructor(storage) {
        this.disposables = [];
        this.lastCursorEvent = 0;
        this.lastScrollEvent = 0;
        this.THROTTLE_MS = 100; // max 10 per second
        this.storage = storage;
    }
    start() {
        if (this.disposables.length > 0) {
            return;
        }
        // Cursor / selection changes
        this.disposables.push(vscode.window.onDidChangeTextEditorSelection(event => {
            try {
                const now = Date.now();
                if (now - this.lastCursorEvent < this.THROTTLE_MS) {
                    return;
                }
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
            }
            catch (err) {
                logger_1.logger.error('MouseRecorder', 'Error recording cursor move', err);
            }
        }));
        // Scroll / visible range changes
        this.disposables.push(vscode.window.onDidChangeTextEditorVisibleRanges(event => {
            try {
                const now = Date.now();
                if (now - this.lastScrollEvent < this.THROTTLE_MS) {
                    return;
                }
                this.lastScrollEvent = now;
                this.storage.store('scroll', {
                    file: event.textEditor.document.fileName,
                    visibleRanges: event.visibleRanges.map(r => ({
                        startLine: r.start.line,
                        endLine: r.end.line,
                    })),
                });
            }
            catch (err) {
                logger_1.logger.error('MouseRecorder', 'Error recording scroll', err);
            }
        }));
        // Active editor switches
        this.disposables.push(vscode.window.onDidChangeActiveTextEditor(editor => {
            try {
                if (editor && editor.document.uri.scheme === 'file') {
                    this.storage.store('editor_switch', {
                        file: editor.document.fileName,
                        languageId: editor.document.languageId,
                        viewColumn: editor.viewColumn,
                    });
                }
            }
            catch (err) {
                logger_1.logger.error('MouseRecorder', 'Error recording editor switch', err);
            }
        }));
        logger_1.logger.info('MouseRecorder', 'Started');
    }
    stop() {
        this.disposables.forEach(d => d.dispose());
        this.disposables = [];
        logger_1.logger.info('MouseRecorder', 'Stopped');
    }
    dispose() {
        this.stop();
    }
}
exports.MouseRecorder = MouseRecorder;
//# sourceMappingURL=MouseRecorder.js.map