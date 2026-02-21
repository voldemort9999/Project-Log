/**
 * JSON Lines (.jsonl) writer for human-readable event backup.
 * Each line is a self-contained JSON object.
 */
export declare class JsonStore {
    private stream;
    private closed;
    constructor(filePath: string);
    /**
     * Write a single event line to the JSONL file.
     */
    writeEvent(timestamp: number, eventType: string, data: object): void;
    /**
     * Flush and close the stream.
     */
    close(): Promise<void>;
}
//# sourceMappingURL=JsonStore.d.ts.map