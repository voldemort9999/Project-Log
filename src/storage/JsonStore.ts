import * as fs from 'fs';
import * as path from 'path';
import { logger } from '../utils/logger';

/**
 * JSON Lines (.jsonl) writer for human-readable event backup.
 * Each line is a self-contained JSON object.
 */
export class JsonStore {
    private stream: fs.WriteStream;
    private closed = false;

    constructor(filePath: string) {
        const dir = path.dirname(filePath);
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }

        this.stream = fs.createWriteStream(filePath, { flags: 'a', encoding: 'utf-8' });

        this.stream.on('error', (err) => {
            logger.error('JsonStore', 'Write stream error', err);
        });

        logger.info('JsonStore', `JSONL file opened: ${filePath}`);
    }

    /**
     * Write a single event line to the JSONL file.
     */
    writeEvent(timestamp: number, eventType: string, data: object): void {
        if (this.closed) { return; }
        try {
            const line = JSON.stringify({ ts: timestamp, type: eventType, data }) + '\n';
            this.stream.write(line);
        } catch (err) {
            logger.error('JsonStore', 'Failed to write event', err);
        }
    }

    /**
     * Flush and close the stream.
     */
    close(): Promise<void> {
        return new Promise((resolve) => {
            if (this.closed) { resolve(); return; }
            this.closed = true;
            this.stream.end(() => {
                logger.info('JsonStore', 'JSONL stream closed');
                resolve();
            });
        });
    }
}
