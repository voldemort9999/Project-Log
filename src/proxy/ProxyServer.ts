import * as http from 'http';
import * as zlib from 'zlib';
import { generateInjectedScript } from './injectedScript';
import { logger } from '../utils/logger';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const httpProxy = require('http-proxy');

/**
 * HTTP Proxy Server with HTML response interception and script injection.
 * Proxies requests to a target dev server and injects the DevRecorder
 * recording script before </body> in HTML responses.
 */
export class ProxyServer {
    private server: http.Server | null = null;
    private proxy: any = null;
    private proxyPort: number;
    private targetPort: number;
    private sessionId: string;
    private wsPort: number;

    constructor(targetPort: number, proxyPort: number, sessionId: string, wsPort: number) {
        this.targetPort = targetPort;
        this.proxyPort = proxyPort;
        this.sessionId = sessionId;
        this.wsPort = wsPort;
    }

    start(): Promise<void> {
        return new Promise((resolve, reject) => {
            try {
                this.proxy = httpProxy.createProxyServer({
                    target: `http://localhost:${this.targetPort}`,
                    ws: true,
                    selfHandleResponse: true,
                });

                this.proxy.on('error', (err: Error, _req: any, res: any) => {
                    logger.error('ProxyServer', `Proxy error for port ${this.targetPort}`, err);
                    if (res && typeof res.writeHead === 'function') {
                        try {
                            res.writeHead(502, { 'Content-Type': 'text/plain' });
                            res.end('DevRecorder Proxy Error: Target server unreachable');
                        } catch {
                            // Response may already be sent
                        }
                    }
                });

                this.proxy.on('proxyRes', (proxyRes: http.IncomingMessage, _req: http.IncomingMessage, res: http.ServerResponse) => {
                    this.handleProxyResponse(proxyRes, _req, res);
                });

                this.server = http.createServer((req, res) => {
                    this.proxy.web(req, res);
                });

                // WebSocket upgrade support
                this.server.on('upgrade', (req: http.IncomingMessage, socket: any, head: Buffer) => {
                    this.proxy.ws(req, socket, head);
                });

                this.server.on('error', (err: NodeJS.ErrnoException) => {
                    if (err.code === 'EADDRINUSE') {
                        logger.warn('ProxyServer', `Port ${this.proxyPort} already in use, trying ${this.proxyPort + 1}`);
                        this.proxyPort++;
                        this.server!.listen(this.proxyPort);
                    } else {
                        logger.error('ProxyServer', 'Server error', err);
                    }
                });

                this.server.listen(this.proxyPort, () => {
                    logger.info('ProxyServer', `Proxy started: localhost:${this.proxyPort} → localhost:${this.targetPort}`);
                    resolve();
                });
            } catch (err) {
                logger.error('ProxyServer', 'Failed to start proxy', err);
                reject(err);
            }
        });
    }

    private handleProxyResponse(proxyRes: http.IncomingMessage, _req: http.IncomingMessage, res: http.ServerResponse): void {
        const contentType = proxyRes.headers['content-type'] || '';
        const isHtml = contentType.includes('text/html');

        if (!isHtml) {
            // Non-HTML: pass through directly
            res.writeHead(proxyRes.statusCode || 200, proxyRes.headers);
            proxyRes.pipe(res);
            return;
        }

        // HTML response: buffer, decompress if needed, inject script, send
        const chunks: Buffer[] = [];
        proxyRes.on('data', (chunk: Buffer) => chunks.push(chunk));
        proxyRes.on('end', () => {
            try {
                let body = Buffer.concat(chunks);
                const encoding = proxyRes.headers['content-encoding'];

                // Decompress if needed
                if (encoding === 'gzip') {
                    body = zlib.gunzipSync(body);
                } else if (encoding === 'br') {
                    body = zlib.brotliDecompressSync(body);
                } else if (encoding === 'deflate') {
                    body = zlib.inflateSync(body);
                }

                let html = body.toString('utf-8');

                // Inject our recording script before </body>
                const injectedScript = generateInjectedScript(this.sessionId, this.wsPort);
                if (html.includes('</body>')) {
                    html = html.replace('</body>', injectedScript + '</body>');
                } else if (html.includes('</html>')) {
                    html = html.replace('</html>', injectedScript + '</html>');
                } else {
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
            } catch (err) {
                logger.error('ProxyServer', 'Error injecting script into HTML', err);
                // Fallback: send original response
                res.writeHead(proxyRes.statusCode || 200, proxyRes.headers);
                res.end(Buffer.concat(chunks));
            }
        });
    }

    getProxyPort(): number {
        return this.proxyPort;
    }

    stop(): void {
        try {
            this.server?.close();
            this.proxy?.close();
            this.server = null;
            this.proxy = null;
            logger.info('ProxyServer', `Proxy stopped for port ${this.targetPort}`);
        } catch (err) {
            logger.error('ProxyServer', 'Error stopping proxy', err);
        }
    }
}
