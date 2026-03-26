import type { AgentTool, SessionStore } from "@mini-openclaw/plugin-sdk";
import type { ProviderRegistry, AgentDelta } from "./provider.js";
import type { AuthProfileStore } from "./auth-profile-store.js";
export type AgentTurnResult = {
    text: string;
    toolCallCount: number;
    stopReason: "end_turn" | "tool_use" | "max_tokens" | "stop";
    compacted: boolean;
};
export type AgentRunnerOptions = {
    sessionStore: SessionStore;
    providerRegistry: ProviderRegistry;
    authProfileStore: AuthProfileStore;
    tools: AgentTool[];
    defaultModel: string;
    defaultSystemPrompt?: string;
    /** Maximum number of tool call rounds before stopping (default: 10) */
    maxToolRounds?: number;
    onDelta?: (delta: AgentDelta) => void;
    signal?: AbortSignal;
};
export declare class ToolRegistry {
    private readonly tools;
    register(tool: AgentTool): void;
    unregister(name: string): void;
    get(name: string): AgentTool | null;
    list(): AgentTool[];
}
export declare class AgentRunner {
    private readonly opts;
    constructor(opts: AgentRunnerOptions);
    run(sessionKey: string, userText: string, overrides?: {
        onDelta?: (delta: AgentDelta) => void;
        signal?: AbortSignal;
    }): Promise<AgentTurnResult>;
    /**
     * Summarize old messages to reduce context window usage.
     * Keeps the last 10 messages verbatim, summarizes everything before.
     */
    private compact;
}
//# sourceMappingURL=agent-runner.d.ts.map