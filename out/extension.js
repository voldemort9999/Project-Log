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
exports.activate = activate;
exports.deactivate = deactivate;
const vscode = __importStar(require("vscode"));
const RecorderController_1 = require("./RecorderController");
const RecorderPanel_1 = require("./panel/RecorderPanel");
const logger_1 = require("./utils/logger");
let controller;
let statusBarItem;
/**
 * Extension activation entry point.
 * Registers commands, creates status bar item, initializes the recorder controller.
 */
function activate(context) {
    logger_1.logger.info('Extension', 'DevRecorder activating...');
    // Create the master controller
    controller = new RecorderController_1.RecorderController();
    // --- Status Bar Item ---
    statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
    statusBarItem.text = '$(circle-filled) DevRecorder';
    statusBarItem.tooltip = 'Open DevRecorder Control Panel';
    statusBarItem.command = 'devrecorder.openPanel';
    statusBarItem.show();
    context.subscriptions.push(statusBarItem);
    // Update status bar based on state
    controller.onState((state) => {
        switch (state) {
            case 'recording':
                statusBarItem.text = '$(record) Recording';
                statusBarItem.color = '#e74c3c';
                break;
            case 'paused':
                statusBarItem.text = '$(debug-pause) Paused';
                statusBarItem.color = '#f39c12';
                break;
            case 'idle':
                statusBarItem.text = '$(circle-filled) DevRecorder';
                statusBarItem.color = undefined;
                break;
        }
    });
    // Update status bar with duration while recording
    controller.onStats((stats) => {
        if (controller.getState() === 'recording') {
            statusBarItem.text = `$(record) Recording — ${stats.durationMs ? formatDurationShort(stats.durationMs) : '0:00'}`;
        }
    });
    // --- Commands ---
    context.subscriptions.push(vscode.commands.registerCommand('devrecorder.openPanel', () => {
        RecorderPanel_1.RecorderPanel.createOrShow(context.extensionUri, controller);
    }));
    context.subscriptions.push(vscode.commands.registerCommand('devrecorder.startRecording', () => {
        controller.startRecording();
    }));
    context.subscriptions.push(vscode.commands.registerCommand('devrecorder.stopRecording', () => {
        controller.stopRecording();
    }));
    context.subscriptions.push(vscode.commands.registerCommand('devrecorder.pauseRecording', () => {
        controller.pauseRecording();
    }));
    // Add controller to disposables
    context.subscriptions.push({ dispose: () => controller.dispose() });
    logger_1.logger.info('Extension', 'DevRecorder activated successfully');
}
function deactivate() {
    controller?.dispose();
    logger_1.logger.info('Extension', 'DevRecorder deactivated');
}
function formatDurationShort(ms) {
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${String(seconds).padStart(2, '0')}`;
}
//# sourceMappingURL=extension.js.map