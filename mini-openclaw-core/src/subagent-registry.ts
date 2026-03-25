import { EventEmitter } from "node:events";
import crypto from "node:crypto";

// ─── Subagent Run Record ──────────────────────────────────────────────────────

export type SubagentStatus = "pending" | "running" | "completed" | "failed" | "terminated";

export interface SubagentRunRecord {
  runId: string;
  parentSessionKey: string;
  childSessionKey: string;
  agentId: string;
  prompt: string;
  status: SubagentStatus;
  createdAt: number;
  startedAt?: number;
  completedAt?: number;
  result?: string;
  error?: string;
  depth: number;
}

// ─── Subagent Registry ────────────────────────────────────────────────────────

export class SubagentRegistry {
  private readonly runs = new Map<string, SubagentRunRecord>();
  private readonly emitter = new EventEmitter();

  register(opts: {
    parentSessionKey: string;
    childSessionKey: string;
    agentId: string;
    prompt: string;
    depth?: number;
  }): SubagentRunRecord {
    const runId = crypto.randomUUID();
    const record: SubagentRunRecord = {
      runId,
      parentSessionKey: opts.parentSessionKey,
      childSessionKey: opts.childSessionKey,
      agentId: opts.agentId,
      prompt: opts.prompt,
      status: "pending",
      createdAt: Date.now(),
      depth: opts.depth ?? 0,
    };
    this.runs.set(runId, record);
    this.emitter.emit("registered", record);
    return record;
  }

  markRunning(runId: string): void {
    const record = this.runs.get(runId);
    if (record) {
      record.status = "running";
      record.startedAt = Date.now();
      this.emitter.emit("running", record);
    }
  }

  complete(runId: string, result?: string): void {
    const record = this.runs.get(runId);
    if (record) {
      record.status = "completed";
      record.completedAt = Date.now();
      record.result = result;
      this.emitter.emit("completed", record);
    }
  }

  fail(runId: string, error: string): void {
    const record = this.runs.get(runId);
    if (record) {
      record.status = "failed";
      record.completedAt = Date.now();
      record.error = error;
      this.emitter.emit("failed", record);
    }
  }

  terminate(runId: string): void {
    const record = this.runs.get(runId);
    if (record && record.status !== "completed") {
      record.status = "terminated";
      record.completedAt = Date.now();
      this.emitter.emit("terminated", record);
    }
  }

  get(runId: string): SubagentRunRecord | null {
    return this.runs.get(runId) ?? null;
  }

  listForSession(sessionKey: string): SubagentRunRecord[] {
    return Array.from(this.runs.values()).filter(
      (r) => r.parentSessionKey === sessionKey || r.childSessionKey === sessionKey,
    );
  }

  listAll(): SubagentRunRecord[] {
    return Array.from(this.runs.values());
  }

  /**
   * Wait for a subagent run to complete (or fail/terminate).
   * Returns the final record.
   */
  waitForCompletion(runId: string, timeoutMs = 300_000): Promise<SubagentRunRecord> {
    return new Promise((resolve, reject) => {
      const record = this.runs.get(runId);
      if (!record) {
        reject(new Error(`Subagent run not found: ${runId}`));
        return;
      }

      if (record.status === "completed" || record.status === "failed" || record.status === "terminated") {
        resolve(record);
        return;
      }

      const timeoutId = setTimeout(() => {
        cleanup();
        reject(new Error(`Subagent run timed out: ${runId}`));
      }, timeoutMs);

      const cleanup = (): void => {
        clearTimeout(timeoutId);
        this.emitter.removeListener("completed", onDone);
        this.emitter.removeListener("failed", onDone);
        this.emitter.removeListener("terminated", onDone);
      };

      const onDone = (r: SubagentRunRecord): void => {
        if (r.runId === runId) {
          cleanup();
          resolve(r);
        }
      };

      this.emitter.on("completed", onDone);
      this.emitter.on("failed", onDone);
      this.emitter.on("terminated", onDone);
    });
  }

  /** Terminate all running subagents for a given parent session */
  terminateAll(parentSessionKey: string): void {
    for (const record of this.listForSession(parentSessionKey)) {
      if (record.status === "running" || record.status === "pending") {
        this.terminate(record.runId);
      }
    }
  }
}
