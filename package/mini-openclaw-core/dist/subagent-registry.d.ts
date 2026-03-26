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
export declare class SubagentRegistry {
    private readonly runs;
    private readonly emitter;
    register(opts: {
        parentSessionKey: string;
        childSessionKey: string;
        agentId: string;
        prompt: string;
        depth?: number;
    }): SubagentRunRecord;
    markRunning(runId: string): void;
    complete(runId: string, result?: string): void;
    fail(runId: string, error: string): void;
    terminate(runId: string): void;
    get(runId: string): SubagentRunRecord | null;
    listForSession(sessionKey: string): SubagentRunRecord[];
    listAll(): SubagentRunRecord[];
    /**
     * Wait for a subagent run to complete (or fail/terminate).
     * Returns the final record.
     */
    waitForCompletion(runId: string, timeoutMs?: number): Promise<SubagentRunRecord>;
    /** Terminate all running subagents for a given parent session */
    terminateAll(parentSessionKey: string): void;
}
//# sourceMappingURL=subagent-registry.d.ts.map