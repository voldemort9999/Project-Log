import * as vscode from 'vscode';
import { RecorderController } from './RecorderController';
import { RecorderPanel } from './panel/RecorderPanel';
import { logger } from './utils/logger';

let controller: RecorderController;
let statusBarItem: vscode.StatusBarItem;

/**
 * Extension activation entry point.
 * Registers commands, creates status bar item, initializes the recorder controller.
 */
export function activate(context: vscode.ExtensionContext) {
    logger.info('Extension', 'DevRecorder activating...');

    // Create the master controller
    controller = new RecorderController();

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
    context.subscriptions.push(
        vscode.commands.registerCommand('devrecorder.openPanel', () => {
            RecorderPanel.createOrShow(context.extensionUri, controller);
        })
    );

    context.subscriptions.push(
        vscode.commands.registerCommand('devrecorder.startRecording', () => {
            controller.startRecording();
        })
    );

    context.subscriptions.push(
        vscode.commands.registerCommand('devrecorder.stopRecording', () => {
            controller.stopRecording();
        })
    );

    context.subscriptions.push(
        vscode.commands.registerCommand('devrecorder.pauseRecording', () => {
            controller.pauseRecording();
        })
    );

    // Add controller to disposables
    context.subscriptions.push({ dispose: () => controller.dispose() });

    logger.info('Extension', 'DevRecorder activated successfully');
}

export function deactivate() {
    controller?.dispose();
    logger.info('Extension', 'DevRecorder deactivated');
}

function formatDurationShort(ms: number): string {
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${String(seconds).padStart(2, '0')}`;
}
