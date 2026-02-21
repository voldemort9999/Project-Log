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
exports.RecorderPanel = void 0;
const vscode = __importStar(require("vscode"));
const logger_1 = require("../utils/logger");
const timestampUtils_1 = require("../utils/timestampUtils");
/**
 * WebView Panel that opens as an editor tab — the DevRecorder control center.
 * Handles bidirectional messaging between the panel UI and the extension.
 */
class RecorderPanel {
    constructor(panel, extensionUri, controller) {
        this.disposed = false;
        this.panel = panel;
        this.extensionUri = extensionUri;
        this.controller = controller;
        // Set panel HTML
        this.panel.webview.html = this.getHtml();
        // Handle messages from the WebView
        this.panel.webview.onDidReceiveMessage((msg) => this.handleMessage(msg), undefined);
        // Handle panel disposal
        this.panel.onDidDispose(() => {
            this.disposed = true;
            RecorderPanel.instance = undefined;
        });
        // Wire controller callbacks → panel updates
        this.controller.onStats((stats) => this.sendStats(stats));
        this.controller.onState((state) => this.sendState(state));
        this.controller.onLog((message) => this.sendLog(message));
    }
    /** Create or reveal the panel */
    static createOrShow(extensionUri, controller) {
        if (RecorderPanel.instance) {
            RecorderPanel.instance.panel.reveal(vscode.ViewColumn.One);
            return RecorderPanel.instance;
        }
        const panel = vscode.window.createWebviewPanel(RecorderPanel.viewType, '🔴 DevRecorder', vscode.ViewColumn.One, {
            enableScripts: true,
            retainContextWhenHidden: true,
            localResourceRoots: [vscode.Uri.joinPath(extensionUri, 'media')],
        });
        RecorderPanel.instance = new RecorderPanel(panel, extensionUri, controller);
        return RecorderPanel.instance;
    }
    handleMessage(msg) {
        try {
            switch (msg.command) {
                case 'start':
                    this.controller.startRecording();
                    break;
                case 'pause':
                    this.controller.pauseRecording();
                    break;
                case 'resume':
                    this.controller.resumeRecording();
                    break;
                case 'stop':
                    this.controller.stopRecording();
                    break;
                case 'update-settings':
                    this.controller.updateSettings(msg.settings);
                    break;
                case 'audio_chunk':
                    this.controller.handleAudioChunk(msg);
                    break;
                case 'video_chunk':
                    this.controller.handleVideoChunk(msg);
                    break;
                case 'browse-folder':
                    this.browseFolder();
                    break;
                case 'ready':
                    // Panel loaded — send current state
                    this.sendState(this.controller.getState());
                    this.sendStats(this.controller.getStats());
                    break;
                default:
                    logger_1.logger.warn('RecorderPanel', `Unknown message command: ${msg.command}`);
            }
        }
        catch (err) {
            logger_1.logger.error('RecorderPanel', 'Error handling panel message', err);
        }
    }
    async browseFolder() {
        const result = await vscode.window.showOpenDialog({
            canSelectFolders: true,
            canSelectFiles: false,
            canSelectMany: false,
            openLabel: 'Select Output Folder',
        });
        if (result && result[0]) {
            this.postMessage({ command: 'folder-selected', path: result[0].fsPath });
        }
    }
    sendStats(stats) {
        this.postMessage({
            command: 'stats-update',
            stats: {
                ...stats,
                durationFormatted: (0, timestampUtils_1.formatDuration)(stats.durationMs),
                dbSizeFormatted: (0, timestampUtils_1.formatFileSize)(stats.dbSizeBytes),
            },
        });
    }
    sendState(state) {
        this.postMessage({ command: 'state-change', state });
    }
    sendLog(message) {
        this.postMessage({ command: 'log', message, timestamp: Date.now() });
    }
    postMessage(msg) {
        if (!this.disposed) {
            this.panel.webview.postMessage(msg);
        }
    }
    getHtml() {
        // Inline panel HTML for reliability (no external file loading issues)
        return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; media-src mediastream: blob:; connect-src ws://localhost:*;">
  <title>DevRecorder</title>
  <style>
    :root {
      --bg: var(--vscode-editor-background, #1e1e1e);
      --fg: var(--vscode-editor-foreground, #cccccc);
      --border: var(--vscode-panel-border, #333);
      --input-bg: var(--vscode-input-background, #3c3c3c);
      --input-fg: var(--vscode-input-foreground, #cccccc);
      --input-border: var(--vscode-input-border, #555);
      --btn-bg: var(--vscode-button-background, #0e639c);
      --btn-fg: var(--vscode-button-foreground, #ffffff);
      --btn-hover: var(--vscode-button-hoverBackground, #1177bb);
      --btn-secondary-bg: var(--vscode-button-secondaryBackground, #3a3d41);
      --btn-secondary-fg: var(--vscode-button-secondaryForeground, #cccccc);
      --accent: #e74c3c;
      --green: #27ae60;
      --yellow: #f39c12;
      --section-bg: var(--vscode-sideBar-background, #252526);
    }

    * { margin: 0; padding: 0; box-sizing: border-box; }

    body {
      font-family: var(--vscode-font-family, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif);
      font-size: var(--vscode-font-size, 13px);
      color: var(--fg);
      background: var(--bg);
      padding: 0;
      overflow-y: auto;
    }

    .container {
      max-width: 800px;
      margin: 0 auto;
      padding: 16px 20px;
    }

    /* Header */
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 12px 16px;
      background: linear-gradient(135deg, rgba(231,76,60,0.15) 0%, rgba(231,76,60,0.05) 100%);
      border: 1px solid rgba(231,76,60,0.3);
      border-radius: 8px;
      margin-bottom: 16px;
    }

    .header-left {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .rec-dot {
      width: 12px;
      height: 12px;
      border-radius: 50%;
      background: var(--accent);
      opacity: 0.4;
      transition: opacity 0.3s;
    }

    .rec-dot.active {
      animation: pulse-dot 1.5s ease-in-out infinite;
      opacity: 1;
    }

    @keyframes pulse-dot {
      0%, 100% { opacity: 1; box-shadow: 0 0 0 0 rgba(231,76,60,0.7); }
      50% { opacity: 0.6; box-shadow: 0 0 0 8px rgba(231,76,60,0); }
    }

    .header h1 {
      font-size: 16px;
      font-weight: 700;
      letter-spacing: 0.5px;
    }

    .session-timer {
      font-family: 'Cascadia Code', 'Fira Code', monospace;
      font-size: 18px;
      font-weight: 600;
      color: var(--accent);
      opacity: 0.7;
      transition: opacity 0.3s;
    }

    .session-timer.active {
      opacity: 1;
    }

    /* Controls */
    .controls {
      display: flex;
      gap: 8px;
      margin-bottom: 16px;
    }

    .btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 8px 18px;
      border: none;
      border-radius: 6px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.15s ease;
      font-family: inherit;
    }

    .btn:hover { transform: translateY(-1px); }
    .btn:active { transform: translateY(0); }
    .btn:disabled { opacity: 0.4; cursor: not-allowed; transform: none; }

    .btn-start {
      background: var(--green);
      color: #fff;
    }
    .btn-start:hover:not(:disabled) { background: #2ecc71; }

    .btn-pause {
      background: var(--yellow);
      color: #000;
    }
    .btn-pause:hover:not(:disabled) { background: #f1c40f; }

    .btn-stop {
      background: var(--accent);
      color: #fff;
    }
    .btn-stop:hover:not(:disabled) { background: #c0392b; }

    /* Sections */
    .section {
      background: var(--section-bg);
      border: 1px solid var(--border);
      border-radius: 8px;
      margin-bottom: 12px;
      overflow: hidden;
    }

    .section-header {
      padding: 10px 14px;
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 1px;
      color: rgba(255,255,255,0.5);
      border-bottom: 1px solid var(--border);
    }

    .section-body {
      padding: 12px 14px;
    }

    /* Checkboxes grid */
    .checkbox-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
    }

    .checkbox-item {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .checkbox-item input[type="checkbox"] {
      width: 16px;
      height: 16px;
      accent-color: var(--btn-bg);
      cursor: pointer;
    }

    .checkbox-item label {
      cursor: pointer;
      font-size: 13px;
    }

    /* Settings rows */
    .settings-row {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 10px;
    }

    .settings-row:last-child { margin-bottom: 0; }

    .settings-row label {
      flex: 0 0 120px;
      font-size: 12px;
      color: rgba(255,255,255,0.6);
    }

    .settings-row select,
    .settings-row input[type="text"],
    .settings-row input[type="number"] {
      flex: 1;
      padding: 6px 10px;
      background: var(--input-bg);
      color: var(--input-fg);
      border: 1px solid var(--input-border);
      border-radius: 4px;
      font-size: 13px;
      font-family: inherit;
      outline: none;
    }

    .settings-row select:focus,
    .settings-row input:focus {
      border-color: var(--btn-bg);
    }

    .btn-browse {
      padding: 6px 12px;
      background: var(--btn-secondary-bg);
      color: var(--btn-secondary-fg);
      border: 1px solid var(--input-border);
      border-radius: 4px;
      cursor: pointer;
      font-size: 12px;
      font-family: inherit;
    }

    .btn-browse:hover { background: #4a4d51; }

    /* Stats */
    .stats-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
    }

    .stat-item {
      text-align: center;
      padding: 8px;
      background: rgba(255,255,255,0.03);
      border-radius: 6px;
    }

    .stat-value {
      font-size: 20px;
      font-weight: 700;
      font-family: 'Cascadia Code', 'Fira Code', monospace;
      color: var(--btn-bg);
      transition: color 0.3s;
    }

    .stat-label {
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      color: rgba(255,255,255,0.4);
      margin-top: 2px;
    }

    /* Status Log */
    .log-container {
      max-height: 200px;
      overflow-y: auto;
      background: rgba(0,0,0,0.2);
      border-radius: 4px;
      padding: 8px;
      font-family: 'Cascadia Code', 'Fira Code', 'Consolas', monospace;
      font-size: 11px;
      line-height: 1.6;
    }

    .log-line {
      color: rgba(255,255,255,0.5);
      white-space: pre-wrap;
      word-break: break-all;
    }

    .log-line .ts {
      color: rgba(255,255,255,0.25);
      margin-right: 8px;
    }

    /* Video preview */
    .video-preview {
      width: 160px;
      height: 90px;
      background: #000;
      border-radius: 4px;
      object-fit: cover;
    }

    /* Scrollbar styling */
    ::-webkit-scrollbar { width: 8px; }
    ::-webkit-scrollbar-track { background: transparent; }
    ::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.15); border-radius: 4px; }
    ::-webkit-scrollbar-thumb:hover { background: rgba(255,255,255,0.25); }
  </style>
</head>
<body>
  <div class="container">
    <!-- Header -->
    <div class="header">
      <div class="header-left">
        <div class="rec-dot" id="recDot"></div>
        <h1>DEV RECORDER</h1>
      </div>
      <div class="session-timer" id="sessionTimer">0:00</div>
    </div>

    <!-- Controls -->
    <div class="controls">
      <button class="btn btn-start" id="btnStart" onclick="onStart()">▶ START RECORDING</button>
      <button class="btn btn-pause" id="btnPause" onclick="onPause()" disabled>⏸ PAUSE</button>
      <button class="btn btn-stop" id="btnStop" onclick="onStop()" disabled>⏹ STOP</button>
    </div>

    <!-- What to Record -->
    <div class="section">
      <div class="section-header">What to Record</div>
      <div class="section-body">
        <div class="checkbox-grid">
          <div class="checkbox-item"><input type="checkbox" id="chkKeystrokes" checked><label for="chkKeystrokes">Keystrokes</label></div>
          <div class="checkbox-item"><input type="checkbox" id="chkMouse" checked><label for="chkMouse">Mouse Movements</label></div>
          <div class="checkbox-item"><input type="checkbox" id="chkFileChanges" checked><label for="chkFileChanges">File Changes</label></div>
          <div class="checkbox-item"><input type="checkbox" id="chkTerminal" checked><label for="chkTerminal">Terminal Output</label></div>
          <div class="checkbox-item"><input type="checkbox" id="chkClipboard" checked><label for="chkClipboard">Clipboard</label></div>
          <div class="checkbox-item"><input type="checkbox" id="chkEditorState" checked><label for="chkEditorState">Editor State</label></div>
          <div class="checkbox-item"><input type="checkbox" id="chkDiagnostics" checked><label for="chkDiagnostics">Diagnostics (Errors)</label></div>
          <div class="checkbox-item"><input type="checkbox" id="chkGit" checked><label for="chkGit">Git Events</label></div>
          <div class="checkbox-item"><input type="checkbox" id="chkAudio"><label for="chkAudio">🎙 Audio Input</label></div>
          <div class="checkbox-item"><input type="checkbox" id="chkWebcam"><label for="chkWebcam">📷 Webcam / OBS</label></div>
          <div class="checkbox-item"><input type="checkbox" id="chkBrowser" checked><label for="chkBrowser">🌐 Browser (proxy)</label></div>
        </div>
      </div>
    </div>

    <!-- Audio Settings -->
    <div class="section" id="audioSection">
      <div class="section-header">Audio Settings</div>
      <div class="section-body">
        <div class="settings-row">
          <label>Input Device:</label>
          <select id="audioDevice"><option value="">Loading...</option></select>
        </div>
        <div class="settings-row">
          <label>Sample Rate:</label>
          <select id="audioSampleRate">
            <option value="44100" selected>44100</option>
            <option value="48000">48000</option>
            <option value="22050">22050</option>
          </select>
        </div>
        <div class="settings-row">
          <label>Channels:</label>
          <select id="audioChannels">
            <option value="1" selected>Mono</option>
            <option value="2">Stereo</option>
          </select>
        </div>
      </div>
    </div>

    <!-- Webcam Settings -->
    <div class="section" id="webcamSection">
      <div class="section-header">Webcam / OBS Settings</div>
      <div class="section-body">
        <div class="settings-row">
          <label>Source:</label>
          <select id="videoDevice"><option value="">Loading...</option></select>
        </div>
        <div class="settings-row">
          <label>Resolution:</label>
          <select id="videoResolution">
            <option value="720p" selected>720p</option>
            <option value="1080p">1080p</option>
            <option value="480p">480p</option>
          </select>
        </div>
        <div class="settings-row">
          <label>FPS:</label>
          <select id="videoFps">
            <option value="30" selected>30</option>
            <option value="24">24</option>
            <option value="15">15</option>
            <option value="60">60</option>
          </select>
        </div>
        <div class="settings-row">
          <label>Preview:</label>
          <video class="video-preview" id="videoPreview" autoplay muted></video>
        </div>
      </div>
    </div>

    <!-- Browser Proxy Settings -->
    <div class="section">
      <div class="section-header">Browser Proxy Settings</div>
      <div class="section-body">
        <div class="settings-row">
          <label>Auto-detect:</label>
          <select id="proxyAutoDetect">
            <option value="true" selected>ON</option>
            <option value="false">OFF</option>
          </select>
        </div>
        <div class="settings-row">
          <label>Watch Ports:</label>
          <input type="text" id="watchPorts" value="3000, 5173, 8080, 4200, 8000">
        </div>
      </div>
    </div>

    <!-- Storage Settings -->
    <div class="section">
      <div class="section-header">Storage Settings</div>
      <div class="section-body">
        <div class="settings-row">
          <label>Output Folder:</label>
          <input type="text" id="outputFolder" value="">
          <button class="btn-browse" onclick="onBrowse()">Browse</button>
        </div>
        <div class="settings-row">
          <label>Format:</label>
          <select id="storageFormat">
            <option value="both" selected>SQLite + JSON</option>
            <option value="sqlite">SQLite Only</option>
            <option value="json">JSON Only</option>
          </select>
        </div>
      </div>
    </div>

    <!-- Live Stats -->
    <div class="section">
      <div class="section-header">Live Stats</div>
      <div class="section-body">
        <div class="stats-grid">
          <div class="stat-item"><div class="stat-value" id="statEvents">0</div><div class="stat-label">Events</div></div>
          <div class="stat-item"><div class="stat-value" id="statKeystrokes">0</div><div class="stat-label">Keystrokes</div></div>
          <div class="stat-item"><div class="stat-value" id="statMouse">0</div><div class="stat-label">Mouse</div></div>
          <div class="stat-item"><div class="stat-value" id="statFiles">0</div><div class="stat-label">Files</div></div>
          <div class="stat-item"><div class="stat-value" id="statTerminal">0</div><div class="stat-label">Terminal</div></div>
          <div class="stat-item"><div class="stat-value" id="statDbSize">0KB</div><div class="stat-label">DB Size</div></div>
        </div>
      </div>
    </div>

    <!-- Status Log -->
    <div class="section">
      <div class="section-header">Status Log</div>
      <div class="section-body" style="padding:0;">
        <div class="log-container" id="logContainer"></div>
      </div>
    </div>
  </div>

  <script>
    (function() {
      const vscode = acquireVsCodeApi();
      let state = 'idle';
      let audioRecorder = null;
      let videoRecorder = null;
      let audioStream = null;
      let videoStream = null;

      // --- UI Elements ---
      const btnStart = document.getElementById('btnStart');
      const btnPause = document.getElementById('btnPause');
      const btnStop = document.getElementById('btnStop');
      const recDot = document.getElementById('recDot');
      const sessionTimer = document.getElementById('sessionTimer');
      const logContainer = document.getElementById('logContainer');

      // --- Communication ---
      window.addEventListener('message', event => {
        const msg = event.data;
        switch (msg.command) {
          case 'stats-update':
            updateStats(msg.stats);
            break;
          case 'state-change':
            updateState(msg.state);
            break;
          case 'log':
            addLog(msg.message, msg.timestamp);
            break;
          case 'folder-selected':
            document.getElementById('outputFolder').value = msg.path;
            break;
        }
      });

      // --- Actions ---
      window.onStart = function() {
        sendSettings();
        if (state === 'paused') {
          vscode.postMessage({ command: 'resume' });
        } else {
          vscode.postMessage({ command: 'start' });
        }
        // Start audio/video if checked
        if (document.getElementById('chkAudio').checked) { startAudio(); }
        if (document.getElementById('chkWebcam').checked) { startVideo(); }
      };

      window.onPause = function() {
        vscode.postMessage({ command: 'pause' });
        stopAudio();
        stopVideo();
      };

      window.onStop = function() {
        vscode.postMessage({ command: 'stop' });
        stopAudio();
        stopVideo();
      };

      window.onBrowse = function() {
        vscode.postMessage({ command: 'browse-folder' });
      };

      function sendSettings() {
        const watchPortsStr = document.getElementById('watchPorts').value;
        const watchPorts = watchPortsStr.split(',').map(s => parseInt(s.trim())).filter(n => !isNaN(n));

        vscode.postMessage({
          command: 'update-settings',
          settings: {
            keystrokes: document.getElementById('chkKeystrokes').checked,
            mouse: document.getElementById('chkMouse').checked,
            fileChanges: document.getElementById('chkFileChanges').checked,
            terminal: document.getElementById('chkTerminal').checked,
            editorState: document.getElementById('chkEditorState').checked,
            clipboard: document.getElementById('chkClipboard').checked,
            diagnostics: document.getElementById('chkDiagnostics').checked,
            git: document.getElementById('chkGit').checked,
            audio: document.getElementById('chkAudio').checked,
            webcam: document.getElementById('chkWebcam').checked,
            browser: document.getElementById('chkBrowser').checked,
            outputFolder: document.getElementById('outputFolder').value,
            audioDeviceId: document.getElementById('audioDevice').value,
            audioSampleRate: parseInt(document.getElementById('audioSampleRate').value),
            audioChannels: parseInt(document.getElementById('audioChannels').value),
            videoDeviceId: document.getElementById('videoDevice').value,
            videoFps: parseInt(document.getElementById('videoFps').value),
            videoResolution: document.getElementById('videoResolution').value,
            proxyAutoDetect: document.getElementById('proxyAutoDetect').value === 'true',
            watchPorts: watchPorts,
          }
        });
      }

      // --- State updates ---
      function updateState(newState) {
        state = newState;
        switch (state) {
          case 'idle':
            btnStart.disabled = false;
            btnStart.textContent = '▶ START RECORDING';
            btnPause.disabled = true;
            btnStop.disabled = true;
            recDot.classList.remove('active');
            sessionTimer.classList.remove('active');
            break;
          case 'recording':
            btnStart.disabled = true;
            btnPause.disabled = false;
            btnStop.disabled = false;
            recDot.classList.add('active');
            sessionTimer.classList.add('active');
            break;
          case 'paused':
            btnStart.disabled = false;
            btnStart.textContent = '▶ RESUME';
            btnPause.disabled = true;
            btnStop.disabled = false;
            recDot.classList.remove('active');
            sessionTimer.classList.remove('active');
            break;
        }
      }

      function updateStats(stats) {
        document.getElementById('statEvents').textContent = formatNumber(stats.totalEvents);
        document.getElementById('statKeystrokes').textContent = formatNumber(stats.keystrokes);
        document.getElementById('statMouse').textContent = formatNumber(stats.mouseEvents);
        document.getElementById('statFiles').textContent = formatNumber(stats.fileChanges);
        document.getElementById('statTerminal').textContent = formatNumber(stats.terminalLines);
        document.getElementById('statDbSize').textContent = stats.dbSizeFormatted || '0KB';
        sessionTimer.textContent = stats.durationFormatted || '0:00';
      }

      function formatNumber(n) {
        if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
        if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
        return String(n);
      }

      function addLog(message, timestamp) {
        const line = document.createElement('div');
        line.className = 'log-line';
        const ts = new Date(timestamp || Date.now());
        const timeStr = ts.toLocaleTimeString('en-US', { hour12: false });
        line.innerHTML = '<span class="ts">[' + timeStr + ']</span>' + escapeHtml(message);
        logContainer.appendChild(line);
        // Keep max 200 lines
        while (logContainer.children.length > 200) {
          logContainer.removeChild(logContainer.firstChild);
        }
        logContainer.scrollTop = logContainer.scrollHeight;
      }

      function escapeHtml(s) {
        return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
      }

      // --- Audio Recording (WebView-based) ---
      async function startAudio() {
        try {
          const deviceId = document.getElementById('audioDevice').value;
          const constraints = { audio: deviceId ? { deviceId: { exact: deviceId } } : true };
          audioStream = await navigator.mediaDevices.getUserMedia(constraints);

          const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
            ? 'audio/webm;codecs=opus' : 'audio/webm';

          audioRecorder = new MediaRecorder(audioStream, { mimeType });

          audioRecorder.ondataavailable = function(e) {
            if (e.data.size > 0) {
              var reader = new FileReader();
              reader.onload = function() {
                vscode.postMessage({
                  command: 'audio_chunk',
                  data: reader.result,
                  timestamp: Date.now(),
                  sampleRate: parseInt(document.getElementById('audioSampleRate').value),
                  channels: parseInt(document.getElementById('audioChannels').value)
                });
              };
              reader.readAsDataURL(e.data);
            }
          };

          audioRecorder.start(30000); // 30s chunks
          addLog('🎙 Audio recording started');
        } catch (err) {
          addLog('⚠ Audio recording failed: ' + err.message);
        }
      }

      function stopAudio() {
        if (audioRecorder && audioRecorder.state !== 'inactive') {
          audioRecorder.stop();
        }
        if (audioStream) {
          audioStream.getTracks().forEach(t => t.stop());
          audioStream = null;
        }
        audioRecorder = null;
      }

      // --- Video Recording (WebView-based) ---
      async function startVideo() {
        try {
          const deviceId = document.getElementById('videoDevice').value;
          const resolution = document.getElementById('videoResolution').value;
          const fps = parseInt(document.getElementById('videoFps').value);
          const dims = resolution === '1080p' ? { w: 1920, h: 1080 }
                     : resolution === '480p' ? { w: 854, h: 480 }
                     : { w: 1280, h: 720 };

          const constraints = {
            video: {
              deviceId: deviceId ? { exact: deviceId } : undefined,
              width: { ideal: dims.w },
              height: { ideal: dims.h },
              frameRate: { ideal: fps }
            }
          };

          videoStream = await navigator.mediaDevices.getUserMedia(constraints);

          // Show preview
          document.getElementById('videoPreview').srcObject = videoStream;

          const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
            ? 'video/webm;codecs=vp9' : 'video/webm';

          videoRecorder = new MediaRecorder(videoStream, { mimeType });

          videoRecorder.ondataavailable = function(e) {
            if (e.data.size > 0) {
              var reader = new FileReader();
              reader.onload = function() {
                vscode.postMessage({
                  command: 'video_chunk',
                  data: reader.result,
                  timestamp: Date.now(),
                  fps: fps,
                  resolution: resolution,
                  source: document.getElementById('videoDevice').selectedOptions[0]?.text || 'webcam'
                });
              };
              reader.readAsDataURL(e.data);
            }
          };

          videoRecorder.start(60000); // 60s chunks
          addLog('📷 Video recording started');
        } catch (err) {
          addLog('⚠ Video recording failed: ' + err.message);
        }
      }

      function stopVideo() {
        if (videoRecorder && videoRecorder.state !== 'inactive') {
          videoRecorder.stop();
        }
        if (videoStream) {
          videoStream.getTracks().forEach(t => t.stop());
          videoStream = null;
        }
        videoRecorder = null;
        document.getElementById('videoPreview').srcObject = null;
      }

      // --- Device Enumeration ---
      async function enumerateDevices() {
        try {
          const devices = await navigator.mediaDevices.enumerateDevices();

          const audioSelect = document.getElementById('audioDevice');
          const videoSelect = document.getElementById('videoDevice');

          audioSelect.innerHTML = '<option value="">Default Microphone</option>';
          videoSelect.innerHTML = '<option value="">None</option>';

          devices.forEach(function(device) {
            var option = document.createElement('option');
            option.value = device.deviceId;

            if (device.kind === 'audioinput') {
              option.textContent = device.label || ('Microphone ' + (audioSelect.options.length));
              audioSelect.appendChild(option);
            } else if (device.kind === 'videoinput') {
              option.textContent = device.label || ('Camera ' + (videoSelect.options.length));
              videoSelect.appendChild(option);
            }
          });
        } catch (err) {
          addLog('⚠ Could not enumerate media devices: ' + err.message);
        }
      }

      // --- Initialize ---
      enumerateDevices();
      addLog('DevRecorder panel loaded');
      vscode.postMessage({ command: 'ready' });
    })();
  </script>
</body>
</html>`;
    }
}
exports.RecorderPanel = RecorderPanel;
RecorderPanel.viewType = 'devrecorder.panel';
//# sourceMappingURL=RecorderPanel.js.map