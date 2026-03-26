import nodeCron from "node-cron";
import crypto from "node:crypto";
import type { CronJob, CronJobRun } from "@mini-openclaw/plugin-sdk";
import { readJobs, appendJobRun } from "./job-store.js";

export type IsolatedAgentRunner = (
  prompt: string,
  sessionKey: string,
) => Promise<{ output: string; error?: string }>;

type ScheduledTask = ReturnType<typeof nodeCron.schedule>;

export class CronScheduler {
  private readonly tasks = new Map<string, ScheduledTask>();
  private agentRunner: IsolatedAgentRunner | null = null;

  setAgentRunner(runner: IsolatedAgentRunner): void {
    this.agentRunner = runner;
  }

  /**
   * Load all enabled jobs from disk and schedule them.
   * Re-entrant: calling again replaces existing schedule.
   */
  loadAndSchedule(): void {
    const jobs = readJobs().filter((j) => j.enabled);

    // Stop tasks for jobs no longer present
    for (const [id, task] of this.tasks) {
      if (!jobs.some((j) => j.id === id)) {
        task.stop();
        this.tasks.delete(id);
      }
    }

    for (const job of jobs) {
      if (!nodeCron.validate(job.schedule)) {
        console.warn(`Cron: Invalid schedule "${job.schedule}" for job ${job.id}`);
        continue;
      }

      // Cancel existing task for this job if rescheduling
      this.tasks.get(job.id)?.stop();

      const task = nodeCron.schedule(job.schedule, () => {
        void this.runJob(job);
      });

      this.tasks.set(job.id, task);
    }
  }

  /** Manually trigger a job immediately (ignores schedule) */
  async triggerJob(jobId: string): Promise<CronJobRun> {
    const jobs = readJobs();
    const job = jobs.find((j) => j.id === jobId);
    if (!job) throw new Error(`Cron job not found: ${jobId}`);
    return this.runJob(job);
  }

  stop(): void {
    for (const [, task] of this.tasks) {
      task.stop();
    }
    this.tasks.clear();
  }

  private async runJob(job: CronJob): Promise<CronJobRun> {
    const runId = crypto.randomUUID();
    const sessionKey = job.sessionKey ?? `cron-${job.id}`;
    const startedAt = Date.now();

    const run: CronJobRun = {
      jobId: job.id,
      runId,
      startedAt,
      exitStatus: "success",
    };

    if (!this.agentRunner) {
      run.exitStatus = "error";
      run.error = "No agent runner configured";
      run.endedAt = Date.now();
      appendJobRun(run);
      return run;
    }

    const timeoutMs = 5 * 60_000; // 5 minute job timeout

    try {
      const result = await Promise.race([
        this.agentRunner(job.prompt, sessionKey),
        new Promise<{ output: string; error?: string }>((_, reject) =>
          setTimeout(() => reject(new Error("Job timed out")), timeoutMs),
        ),
      ]);

      run.output = result.output;
      if (result.error) {
        run.exitStatus = "error";
        run.error = result.error;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes("timed out")) {
        run.exitStatus = "timeout";
      } else {
        run.exitStatus = "error";
      }
      run.error = msg;
    }

    run.endedAt = Date.now();
    appendJobRun(run);
    return run;
  }
}
