import { EventEmitter } from "node:events";
import crypto from "node:crypto";
// ─── Subagent Registry ────────────────────────────────────────────────────────
export class SubagentRegistry {
    runs = new Map();
    emitter = new EventEmitter();
    register(opts) {
        const runId = crypto.randomUUID();
        const record = {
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
    markRunning(runId) {
        const record = this.runs.get(runId);
        if (record) {
            record.status = "running";
            record.startedAt = Date.now();
            this.emitter.emit("running", record);
        }
    }
    complete(runId, result) {
        const record = this.runs.get(runId);
        if (record) {
            record.status = "completed";
            record.completedAt = Date.now();
            record.result = result;
            this.emitter.emit("completed", record);
        }
    }
    fail(runId, error) {
        const record = this.runs.get(runId);
        if (record) {
            record.status = "failed";
            record.completedAt = Date.now();
            record.error = error;
            this.emitter.emit("failed", record);
        }
    }
    terminate(runId) {
        const record = this.runs.get(runId);
        if (record && record.status !== "completed") {
            record.status = "terminated";
            record.completedAt = Date.now();
            this.emitter.emit("terminated", record);
        }
    }
    get(runId) {
        return this.runs.get(runId) ?? null;
    }
    listForSession(sessionKey) {
        return Array.from(this.runs.values()).filter((r) => r.parentSessionKey === sessionKey || r.childSessionKey === sessionKey);
    }
    listAll() {
        return Array.from(this.runs.values());
    }
    /**
     * Wait for a subagent run to complete (or fail/terminate).
     * Returns the final record.
     */
    waitForCompletion(runId, timeoutMs = 300_000) {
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
            const cleanup = () => {
                clearTimeout(timeoutId);
                this.emitter.removeListener("completed", onDone);
                this.emitter.removeListener("failed", onDone);
                this.emitter.removeListener("terminated", onDone);
            };
            const onDone = (r) => {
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
    terminateAll(parentSessionKey) {
        for (const record of this.listForSession(parentSessionKey)) {
            if (record.status === "running" || record.status === "pending") {
                this.terminate(record.runId);
            }
        }
    }
}
//# sourceMappingURL=subagent-registry.js.map