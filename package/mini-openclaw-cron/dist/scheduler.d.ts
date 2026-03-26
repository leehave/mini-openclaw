import type { CronJobRun } from "@mini-openclaw/plugin-sdk";
export type IsolatedAgentRunner = (prompt: string, sessionKey: string) => Promise<{
    output: string;
    error?: string;
}>;
export declare class CronScheduler {
    private readonly tasks;
    private agentRunner;
    setAgentRunner(runner: IsolatedAgentRunner): void;
    /**
     * Load all enabled jobs from disk and schedule them.
     * Re-entrant: calling again replaces existing schedule.
     */
    loadAndSchedule(): void;
    /** Manually trigger a job immediately (ignores schedule) */
    triggerJob(jobId: string): Promise<CronJobRun>;
    stop(): void;
    private runJob;
}
//# sourceMappingURL=scheduler.d.ts.map