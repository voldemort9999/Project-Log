/**
 * HTTP Proxy Server with HTML response interception and script injection.
 * Proxies requests to a target dev server and injects the DevRecorder
 * recording script before </body> in HTML responses.
 */
export declare class ProxyServer {
    private server;
    private proxy;
    private proxyPort;
    private targetPort;
    private sessionId;
    private wsPort;
    constructor(targetPort: number, proxyPort: number, sessionId: string, wsPort: number);
    start(): Promise<void>;
    private handleProxyResponse;
    getProxyPort(): number;
    stop(): void;
}
//# sourceMappingURL=ProxyServer.d.ts.map