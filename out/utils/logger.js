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
exports.logger = void 0;
const vscode = __importStar(require("vscode"));
/**
 * Centralized logger for DevRecorder.
 * Outputs to a VS Code OutputChannel and optionally to the console.
 */
class Logger {
    constructor() {
        this.outputChannel = vscode.window.createOutputChannel('DevRecorder');
    }
    static getInstance() {
        if (!Logger.instance) {
            Logger.instance = new Logger();
        }
        return Logger.instance;
    }
    info(source, message) {
        const line = `[${this.timestamp()}] [INFO] [${source}] ${message}`;
        this.outputChannel.appendLine(line);
    }
    warn(source, message) {
        const line = `[${this.timestamp()}] [WARN] [${source}] ${message}`;
        this.outputChannel.appendLine(line);
    }
    error(source, message, err) {
        const errMsg = err instanceof Error ? err.message : String(err ?? '');
        const line = `[${this.timestamp()}] [ERROR] [${source}] ${message}${errMsg ? ' — ' + errMsg : ''}`;
        this.outputChannel.appendLine(line);
    }
    debug(source, message) {
        const line = `[${this.timestamp()}] [DEBUG] [${source}] ${message}`;
        this.outputChannel.appendLine(line);
    }
    show() {
        this.outputChannel.show(true);
    }
    timestamp() {
        return new Date().toISOString();
    }
    dispose() {
        this.outputChannel.dispose();
    }
}
exports.logger = Logger.getInstance();
//# sourceMappingURL=logger.js.map