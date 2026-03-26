import type { CronJob, CronJobRun } from "@mini-openclaw/plugin-sdk";
export declare function readJobs(): CronJob[];
export declare function getJob(id: string): CronJob | null;
export declare function addJob(opts: {
    schedule: string;
    prompt: string;
    sessionKey?: string;
}): CronJob;
export declare function updateJob(id: string, update: Partial<CronJob>): void;
export declare function removeJob(id: string): void;
export declare function appendJobRun(run: CronJobRun): void;
export declare function getJobHistory(jobId: string, limit?: number): CronJobRun[];
//# sourceMappingURL=job-store.d.ts.map