import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import type { CronJob, CronJobRun } from "@mini-openclaw/plugin-sdk";

function resolveBaseDir(): string {
  return process.env.MINI_OPENCLAW_BASE_DIR ?? path.join(os.homedir(), ".mini-openclaw");
}

function resolveJobsPath(): string {
  return process.env.MINI_OPENCLAW_CRON_JOBS_PATH ?? path.join(resolveBaseDir(), "cron-jobs.json");
}

function resolveHistoryDir(): string {
  return process.env.MINI_OPENCLAW_CRON_HISTORY_DIR ?? path.join(resolveBaseDir(), "cron-history");
}

// ─── Job Store ────────────────────────────────────────────────────────────────

export function readJobs(): CronJob[] {
  const jobsPath = resolveJobsPath();
  if (!fs.existsSync(jobsPath)) return [];
  try {
    return JSON.parse(fs.readFileSync(jobsPath, "utf8")) as CronJob[];
  } catch {
    return [];
  }
}

function writeJobs(jobs: CronJob[]): void {
  const jobsPath = resolveJobsPath();
  fs.mkdirSync(path.dirname(jobsPath), { recursive: true });
  fs.writeFileSync(jobsPath, JSON.stringify(jobs, null, 2), "utf8");
}

export function getJob(id: string): CronJob | null {
  return readJobs().find((j) => j.id === id) ?? null;
}

export function addJob(opts: {
  schedule: string;
  prompt: string;
  sessionKey?: string;
}): CronJob {
  const jobs = readJobs();
  const job: CronJob = {
    id: crypto.randomUUID(),
    schedule: opts.schedule,
    prompt: opts.prompt,
    sessionKey: opts.sessionKey,
    enabled: true,
    createdAt: Date.now(),
  };
  jobs.push(job);
  writeJobs(jobs);
  return job;
}

export function updateJob(id: string, update: Partial<CronJob>): void {
  const jobs = readJobs();
  const idx = jobs.findIndex((j) => j.id === id);
  if (idx < 0) throw new Error(`Cron job not found: ${id}`);
  jobs[idx] = { ...jobs[idx]!, ...update };
  writeJobs(jobs);
}

export function removeJob(id: string): void {
  writeJobs(readJobs().filter((j) => j.id !== id));
}

// ─── History Store ────────────────────────────────────────────────────────────

function jobHistoryDir(jobId: string): string {
  return path.join(resolveHistoryDir(), jobId);
}

export function appendJobRun(run: CronJobRun): void {
  const dir = jobHistoryDir(run.jobId);
  fs.mkdirSync(dir, { recursive: true });
  const line = JSON.stringify(run) + "\n";
  fs.appendFileSync(path.join(dir, "runs.jsonl"), line, "utf8");

  // Update lastRunAt on the job
  try {
    updateJob(run.jobId, { lastRunAt: run.startedAt });
  } catch {
    // Job may have been removed
  }
}

export function getJobHistory(jobId: string, limit = 20): CronJobRun[] {
  const runsPath = path.join(jobHistoryDir(jobId), "runs.jsonl");
  if (!fs.existsSync(runsPath)) return [];
  const lines = fs.readFileSync(runsPath, "utf8").split("\n").filter(Boolean);
  const runs: CronJobRun[] = [];
  for (const line of lines) {
    try {
      runs.push(JSON.parse(line) as CronJobRun);
    } catch {
      // skip malformed lines
    }
  }
  return runs.slice(-limit).reverse();
}
