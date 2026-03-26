import type { AgentTool, ExecSecurity, ExecAsk, ExecApprovalRequest } from "@mini-openclaw/plugin-sdk";
export declare function addAllowlistEntry(pattern: string, sessionKey?: string): void;
export type ProcessSession = {
    id: string;
    command: string;
    pid?: number;
    startedAt: number;
    exitedAt?: number;
    exitCode?: number;
    stdout: string;
    stderr: string;
    status: "running" | "exited" | "killed";
};
export declare function getProcessSession(id: string): ProcessSession | null;
export declare function listProcessSessions(): ProcessSession[];
export type ExecToolOptions = {
    security?: ExecSecurity;
    ask?: ExecAsk;
    sessionKey?: string;
    workdir?: string;
    /**
     * Called when the tool needs approval. Returns the decision.
     * If not provided, defaults to "deny" when ask is not "off".
     */
    onApprovalRequest?: (req: ExecApprovalRequest) => Promise<"allow-once" | "allow-always" | "deny">;
};
export declare function createExecTool(opts?: ExecToolOptions): AgentTool;
//# sourceMappingURL=exec-tool.d.ts.map