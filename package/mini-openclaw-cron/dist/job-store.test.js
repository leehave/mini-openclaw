import { describe, it, expect, beforeEach, afterEach } from "vitest";
import os from "node:os";
import fs from "node:fs";
import path from "node:path";
import { readJobs, addJob, getJob, updateJob, removeJob, appendJobRun, getJobHistory, } from "./job-store.js";
let testDir;
beforeEach(() => {
    testDir = fs.mkdtempSync(path.join(os.tmpdir(), "mini-openclaw-cron-test-"));
    process.env.MINI_OPENCLAW_CRON_JOBS_PATH = path.join(testDir, "cron-jobs.json");
    process.env.MINI_OPENCLAW_CRON_HISTORY_DIR = path.join(testDir, "cron-history");
});
afterEach(() => {
    delete process.env.MINI_OPENCLAW_CRON_JOBS_PATH;
    delete process.env.MINI_OPENCLAW_CRON_HISTORY_DIR;
    fs.rmSync(testDir, { recursive: true, force: true });
});
describe("Job Store", () => {
    it("readJobs returns empty array when no file exists", () => {
        expect(readJobs()).toEqual([]);
    });
    it("addJob creates a job with a unique id", () => {
        const job = addJob({ schedule: "0 9 * * *", prompt: "good morning" });
        expect(job.id).toBeTruthy();
        expect(job.schedule).toBe("0 9 * * *");
        expect(job.prompt).toBe("good morning");
        expect(job.enabled).toBe(true);
        expect(typeof job.createdAt).toBe("number");
    });
    it("readJobs returns added jobs", () => {
        addJob({ schedule: "* * * * *", prompt: "tick" });
        addJob({ schedule: "0 8 * * *", prompt: "morning" });
        expect(readJobs()).toHaveLength(2);
    });
    it("addJob with optional sessionKey", () => {
        const job = addJob({ schedule: "* * * * *", prompt: "bound", sessionKey: "sess-abc" });
        expect(job.sessionKey).toBe("sess-abc");
    });
    it("getJob returns the correct job by id", () => {
        const job = addJob({ schedule: "0 12 * * *", prompt: "noon" });
        const found = getJob(job.id);
        expect(found?.id).toBe(job.id);
        expect(found?.prompt).toBe("noon");
    });
    it("getJob returns null for unknown id", () => {
        expect(getJob("non-existent-id")).toBeNull();
    });
    it("updateJob modifies specified fields", () => {
        const job = addJob({ schedule: "0 9 * * *", prompt: "original" });
        updateJob(job.id, { prompt: "updated", enabled: false });
        const updated = getJob(job.id);
        expect(updated?.prompt).toBe("updated");
        expect(updated?.enabled).toBe(false);
        expect(updated?.schedule).toBe("0 9 * * *"); // unchanged
    });
    it("updateJob throws for unknown id", () => {
        expect(() => updateJob("no-such-id", { enabled: false })).toThrow("Cron job not found");
    });
    it("removeJob deletes the job from the list", () => {
        const job1 = addJob({ schedule: "* * * * *", prompt: "keep" });
        const job2 = addJob({ schedule: "0 0 * * *", prompt: "remove" });
        removeJob(job2.id);
        const jobs = readJobs();
        expect(jobs.some((j) => j.id === job1.id)).toBe(true);
        expect(jobs.some((j) => j.id === job2.id)).toBe(false);
    });
    it("removeJob on unknown id is a no-op", () => {
        addJob({ schedule: "* * * * *", prompt: "survive" });
        expect(() => removeJob("does-not-exist")).not.toThrow();
        expect(readJobs()).toHaveLength(1);
    });
});
describe("Job History Store", () => {
    it("getJobHistory returns empty array when no history", () => {
        expect(getJobHistory("job-1")).toEqual([]);
    });
    it("appendJobRun stores a run and getJobHistory returns it", () => {
        const job = addJob({ schedule: "* * * * *", prompt: "run me" });
        const run = {
            jobId: job.id,
            runId: "run-1",
            startedAt: Date.now(),
            endedAt: Date.now() + 500,
            output: "done",
            exitStatus: "success",
        };
        appendJobRun(run);
        const history = getJobHistory(job.id);
        expect(history).toHaveLength(1);
        expect(history[0]?.runId).toBe("run-1");
        expect(history[0]?.output).toBe("done");
    });
    it("appendJobRun updates job lastRunAt", () => {
        const job = addJob({ schedule: "* * * * *", prompt: "track time" });
        const startedAt = Date.now();
        appendJobRun({
            jobId: job.id,
            runId: "run-2",
            startedAt,
            endedAt: startedAt + 100,
            output: "",
            exitStatus: "success",
        });
        const updated = getJob(job.id);
        expect(updated?.lastRunAt).toBe(startedAt);
    });
    it("getJobHistory returns runs in descending order (newest first)", () => {
        const job = addJob({ schedule: "* * * * *", prompt: "order test" });
        for (let i = 1; i <= 3; i++) {
            appendJobRun({
                jobId: job.id,
                runId: `run-${i}`,
                startedAt: i * 1000,
                endedAt: i * 1000 + 100,
                output: `run ${i}`,
                exitStatus: "success",
            });
        }
        const history = getJobHistory(job.id);
        expect(history[0]?.runId).toBe("run-3"); // most recent first
        expect(history[1]?.runId).toBe("run-2");
        expect(history[2]?.runId).toBe("run-1");
    });
    it("getJobHistory respects the limit parameter", () => {
        const job = addJob({ schedule: "* * * * *", prompt: "limit test" });
        for (let i = 1; i <= 5; i++) {
            appendJobRun({
                jobId: job.id,
                runId: `run-${i}`,
                startedAt: i * 1000,
                endedAt: i * 1000 + 100,
                output: "",
                exitStatus: "success",
            });
        }
        const history = getJobHistory(job.id, 2);
        expect(history).toHaveLength(2);
    });
});
//# sourceMappingURL=job-store.test.js.map