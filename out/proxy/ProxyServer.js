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
exports.ProxyServer = void 0;
const http = __importStar(require("http"));
const zlib = __importStar(require("zlib"));
const injectedScript_1 = require("./injectedScript");
const logger_1 = require("../utils/logger");
// eslint-disable-next-line @typescript-eslint/no-var-requires
const httpProxy = require('http-proxy');
/**
 * HTTP Proxy Server with HTML response interception and script injection.
 * Proxies requests to a target dev server and injects the DevRecorder
 * recording script before </body> in HTML responses.
 */
class ProxyServer {
    constructor(targetPort, proxyPort, sessionId, wsPort) {
        this.server = null;
        this.proxy = null;
        this.targetPort = targetPort;
        this.proxyPort = proxyPort;
        this.sessionId = sessionId;
        this.wsPort = wsPort;
    }
    start() {
        return new Promise((resolve, reject) => {
            try {
                this.proxy = httpProxy.createProxyServer({
                    target: `http://localhost:${this.targetPort}`,
                    ws: true,
                    selfHandleResponse: true,
                });
                this.proxy.on('error', (err, _req, res) => {
                    logger_1.logger.error('ProxyServer', `Proxy error for port ${this.targetPort}`, err);
                    if (res && typeof res.writeHead === 'function') {
                        try {
                            res.writeHead(502, { 'Content-Type': 'text/plain' });
                            res.end('DevRecorder Proxy Error: Target server unreachable');
                        }
                        catch {
                            // Response may already be sent
                        }
                    }
                });
                this.proxy.on('proxyRes', (proxyRes, _req, res) => {
                    this.handleProxyResponse(proxyRes, _req, res);
                });
                this.server = http.createServer((req, res) => {
                    this.proxy.web(req, res);
                });
                // WebSocket upgrade support
                this.server.on('upgrade', (req, socket, head) => {
                    this.proxy.ws(req, socket, head);
                });
                this.server.on('error', (err) => {
                    if (err.code === 'EADDRINUSE') {
                        logger_1.logger.warn('ProxyServer', `Port ${this.proxyPort} already in use, trying ${this.proxyPort + 1}`);
                        this.proxyPort++;
                        this.server.listen(this.proxyPort);
                    }
                    else {
                        logger_1.logger.error('ProxyServer', 'Server error', err);
                    }
                });
                this.server.listen(this.proxyPort, () => {
                    logger_1.logger.info('ProxyServer', `Proxy started: localhost:${this.proxyPort} → localhost:${this.targetPort}`);
                    resolve();
                });
            }
            catch (err) {
                logger_1.logger.error('ProxyServer', 'Failed to start proxy', err);
                reject(err);
            }
        });
    }
    handleProxyResponse(proxyRes, _req, res) {
        const contentType = proxyRes.headers['content-type'] || '';
        const isHtml = contentType.includes('text/html');
        if (!isHtml) {
            // Non-HTML: pass through directly
            res.writeHead(proxyRes.statusCode || 200, proxyRes.headers);
            proxyRes.pipe(res);
            return;
        }
        // HTML response: buffer, decompress if needed, inject script, send
        const chunks = [];
        proxyRes.on('data', (chunk) => chunks.push(chunk));
        proxyRes.on('end', () => {
            try {
                let body = Buffer.concat(chunks);
                const encoding = proxyRes.headers['content-encoding'];
                // Decompress if needed
                if (encoding === 'gzip') {
                    body = zlib.gunzipSync(body);
                }
                else if (encoding === 'br') {
                    body = zlib.brotliDecompressSync(body);
                }
                else if (encoding === 'deflate') {
                    body = zlib.inflateSync(body);
                }
                let html = body.toString('utf-8');
                // Inject our recording script before </body>
                const injectedScript = (0, injectedScript_1.generateInjectedScript)(this.sessionId, this.wsPort);
                if (html.includes('</body>')) {
                    html = html.replace('</body>', injectedScript + '</body>');
                }
                else if (html.includes('</html>')) {
                    html = html.replace('</html>', injectedScript + '</html>');
                }
                else {
                    html += injectedScript;
                }
                const newBody = Buffer.from(html, 'utf-8');
                // Copy headers, update content-length, remove content-encoding (we decompressed)
                const headers = { ...proxyRes.headers };
                headers['content-length'] = String(newBody.length);
                delete headers['content-encoding'];
                delete headers['transfer-encoding'];
                // Remove CSP that might block our injected script
                delete headers['content-security-policy'];
                delete headers['content-security-policy-report-only'];
                res.writeHead(proxyRes.statusCode || 200, headers);
                res.end(newBody);
            }
            catch (err) {
                logger_1.logger.error('ProxyServer', 'Error injecting script into HTML', err);
                // Fallback: send original response
                res.writeHead(proxyRes.statusCode || 200, proxyRes.headers);
                res.end(Buffer.concat(chunks));
            }
        });
    }
    getProxyPort() {
        return this.proxyPort;
    }
    stop() {
        try {
            this.server?.close();
            this.proxy?.close();
            this.server = null;
            this.proxy = null;
            logger_1.logger.info('ProxyServer', `Proxy stopped for port ${this.targetPort}`);
        }
        catch (err) {
            logger_1.logger.error('ProxyServer', 'Error stopping proxy', err);
        }
    }
}
exports.ProxyServer = ProxyServer;
//# sourceMappingURL=ProxyServer.js.map