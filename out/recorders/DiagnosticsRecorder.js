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
exports.DiagnosticsRecorder = void 0;
const vscode = __importStar(require("vscode"));
const logger_1 = require("../utils/logger");
/**
 * Records diagnostics changes — errors, warnings, hints from all language servers/linters.
 */
class DiagnosticsRecorder {
    constructor(storage) {
        this.disposable = null;
        this.storage = storage;
    }
    start() {
        if (this.disposable) {
            return;
        }
        this.disposable = vscode.languages.onDidChangeDiagnostics(event => {
            try {
                for (const uri of event.uris) {
                    if (uri.scheme !== 'file') {
                        continue;
                    }
                    const diags = vscode.languages.getDiagnostics(uri);
                    this.storage.store('diagnostics_change', {
                        file: uri.fsPath,
                        errors: diags.filter(d => d.severity === vscode.DiagnosticSeverity.Error).length,
                        warnings: diags.filter(d => d.severity === vscode.DiagnosticSeverity.Warning).length,
                        infos: diags.filter(d => d.severity === vscode.DiagnosticSeverity.Information).length,
                        hints: diags.filter(d => d.severity === vscode.DiagnosticSeverity.Hint).length,
                        total: diags.length,
                        diagnostics: diags.slice(0, 50).map(d => ({
                            severity: d.severity,
                            message: d.message,
                            code: typeof d.code === 'object' ? d.code.value : d.code,
                            source: d.source,
                            line: d.range.start.line,
                            col: d.range.start.character,
                            endLine: d.range.end.line,
                            endCol: d.range.end.character,
                        })),
                    });
                }
            }
            catch (err) {
                logger_1.logger.error('DiagnosticsRecorder', 'Error recording diagnostics', err);
            }
        });
        logger_1.logger.info('DiagnosticsRecorder', 'Started');
    }
    stop() {
        this.disposable?.dispose();
        this.disposable = null;
        logger_1.logger.info('DiagnosticsRecorder', 'Stopped');
    }
    dispose() {
        this.stop();
    }
}
exports.DiagnosticsRecorder = DiagnosticsRecorder;
//# sourceMappingURL=DiagnosticsRecorder.js.map