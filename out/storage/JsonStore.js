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
exports.JsonStore = void 0;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const logger_1 = require("../utils/logger");
/**
 * JSON Lines (.jsonl) writer for human-readable event backup.
 * Each line is a self-contained JSON object.
 */
class JsonStore {
    constructor(filePath) {
        this.closed = false;
        const dir = path.dirname(filePath);
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        this.stream = fs.createWriteStream(filePath, { flags: 'a', encoding: 'utf-8' });
        this.stream.on('error', (err) => {
            logger_1.logger.error('JsonStore', 'Write stream error', err);
        });
        logger_1.logger.info('JsonStore', `JSONL file opened: ${filePath}`);
    }
    /**
     * Write a single event line to the JSONL file.
     */
    writeEvent(timestamp, eventType, data) {
        if (this.closed) {
            return;
        }
        try {
            const line = JSON.stringify({ ts: timestamp, type: eventType, data }) + '\n';
            this.stream.write(line);
        }
        catch (err) {
            logger_1.logger.error('JsonStore', 'Failed to write event', err);
        }
    }
    /**
     * Flush and close the stream.
     */
    close() {
        return new Promise((resolve) => {
            if (this.closed) {
                resolve();
                return;
            }
            this.closed = true;
            this.stream.end(() => {
                logger_1.logger.info('JsonStore', 'JSONL stream closed');
                resolve();
            });
        });
    }
}
exports.JsonStore = JsonStore;
//# sourceMappingURL=JsonStore.js.map