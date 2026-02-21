import * as vscode from 'vscode';
import { StorageManager } from '../storage/StorageManager';
import { logger } from '../utils/logger';

/**
 * Records Git state changes: branch, ahead/behind, working tree, staged files.
 * Uses VS Code's built-in Git extension API.
 * Polls every 10 seconds + reacts to state changes.
 */
export class GitRecorder {
    private disposables: vscode.Disposable[] = [];
    private storage: StorageManager;
    private pollInterval: ReturnType<typeof setInterval> | null = null;
    private lastBranch = '';

    constructor(storage: StorageManager) {
        this.storage = storage;
    }

    start(): void {
        if (this.disposables.length > 0) { return; }

        try {
            const gitExtension = vscode.extensions.getExtension('vscode.git')?.exports;
            if (!gitExtension) {
                logger.warn('GitRecorder', 'Git extension not found — Git recording disabled');
                return;
            }

            const git = gitExtension.getAPI(1);
            if (!git) {
                logger.warn('GitRecorder', 'Git API not available');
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
            const repoListener = git.onDidOpenRepository((repo: any) => {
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
                } catch (err) {
                    logger.error('GitRecorder', 'Error in Git poll', err);
                }
            }, 10000);

            logger.info('GitRecorder', 'Started');
        } catch (err) {
            logger.error('GitRecorder', 'Failed to initialize Git recorder', err);
        }
    }

    private recordGitState(repo: any): void {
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
        } catch (err) {
            logger.error('GitRecorder', 'Error recording Git state', err);
        }
    }

    stop(): void {
        this.disposables.forEach(d => d.dispose());
        this.disposables = [];
        if (this.pollInterval) {
            clearInterval(this.pollInterval);
            this.pollInterval = null;
        }
        this.lastBranch = '';
        logger.info('GitRecorder', 'Stopped');
    }

    dispose(): void {
        this.stop();
    }
}
