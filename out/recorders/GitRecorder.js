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
exports.GitRecorder = void 0;
const vscode = __importStar(require("vscode"));
const logger_1 = require("../utils/logger");
/**
 * Records Git state changes: branch, ahead/behind, working tree, staged files.
 * Uses VS Code's built-in Git extension API.
 * Polls every 10 seconds + reacts to state changes.
 */
class GitRecorder {
    constructor(storage) {
        this.disposables = [];
        this.pollInterval = null;
        this.lastBranch = '';
        this.storage = storage;
    }
    start() {
        if (this.disposables.length > 0) {
            return;
        }
        try {
            const gitExtension = vscode.extensions.getExtension('vscode.git')?.exports;
            if (!gitExtension) {
                logger_1.logger.warn('GitRecorder', 'Git extension not found — Git recording disabled');
                return;
            }
            const git = gitExtension.getAPI(1);
            if (!git) {
                logger_1.logger.warn('GitRecorder', 'Git API not available');
                return;
            }
            // React to repository state changes
            if (git.repositories.length > 0) {
                for (const repo of git.repositories) {
                    const stateListener = repo.state.onDidChange(() => {
                        this.recordGitState(repo);
                    });
                    this.disposables.push(stateListener);
                }
            }
            // React to new repositories being added
            const repoListener = git.onDidOpenRepository((repo) => {
                const stateListener = repo.state.onDidChange(() => {
                    this.recordGitState(repo);
                });
                this.disposables.push(stateListener);
            });
            this.disposables.push(repoListener);
            // Poll every 10 seconds
            this.pollInterval = setInterval(() => {
                try {
                    if (git.repositories.length > 0) {
                        this.recordGitState(git.repositories[0]);
                    }
                }
                catch (err) {
                    logger_1.logger.error('GitRecorder', 'Error in Git poll', err);
                }
            }, 10000);
            logger_1.logger.info('GitRecorder', 'Started');
        }
        catch (err) {
            logger_1.logger.error('GitRecorder', 'Failed to initialize Git recorder', err);
        }
    }
    recordGitState(repo) {
        try {
            const head = repo.state?.HEAD;
            const branch = head?.name ?? 'unknown';
            const ahead = head?.ahead ?? 0;
            const behind = head?.behind ?? 0;
            const workingChanges = repo.state?.workingTreeChanges?.length ?? 0;
            const stagedChanges = repo.state?.indexChanges?.length ?? 0;
            const mergeChanges = repo.state?.mergeChanges?.length ?? 0;
            // Detect branch change
            if (branch !== this.lastBranch && this.lastBranch !== '') {
                this.storage.store('git_branch_change', {
                    from: this.lastBranch,
                    to: branch,
                });
            }
            this.lastBranch = branch;
            this.storage.store('git_state_change', {
                branch,
                ahead,
                behind,
                changedFilesCount: workingChanges,
                stagedFilesCount: stagedChanges,
                mergeConflicts: mergeChanges,
                commit: head?.commit?.substring(0, 8) ?? null,
            });
        }
        catch (err) {
            logger_1.logger.error('GitRecorder', 'Error recording Git state', err);
        }
    }
    stop() {
        this.disposables.forEach(d => d.dispose());
        this.disposables = [];
        if (this.pollInterval) {
            clearInterval(this.pollInterval);
            this.pollInterval = null;
        }
        this.lastBranch = '';
        logger_1.logger.info('GitRecorder', 'Stopped');
    }
    dispose() {
        this.stop();
    }
}
exports.GitRecorder = GitRecorder;
//# sourceMappingURL=GitRecorder.js.map