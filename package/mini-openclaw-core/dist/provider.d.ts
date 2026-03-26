import type { Message, AgentTool, AgentToolResult, JsonValue } from "@mini-openclaw/plugin-sdk";
export type AgentDelta = {
    type: "text";
    text: string;
} | {
    type: "tool_use_start";
    id: string;
    name: string;
} | {
    type: "tool_use_input";
    id: string;
    inputDelta: string;
} | {
    type: "tool_use_result";
    id: string;
    result: AgentToolResult;
} | {
    type: "done";
    stopReason: "end_turn" | "tool_use" | "max_tokens" | "stop";
};
export type ProviderRunOptions = {
    model: string;
    systemPrompt?: string;
    messages: Message[];
    tools: AgentTool[];
    signal?: AbortSignal;
    maxTokens?: number;
    temperature?: number;
    onDelta: (delta: AgentDelta) => void;
};
export interface Provider {
    name: string;
    /** Provider-specific model prefixes this provider handles, e.g. ["gpt-", "o1"] */
    modelPrefixes: string[];
    run(opts: ProviderRunOptions): Promise<void>;
}
export declare class ProviderRegistry {
    private readonly providers;
    register(provider: Provider): void;
    get(name: string): Provider | null;
    /** Resolve the right provider for a given model string */
    resolveForModel(model: string): Provider | null;
    list(): Provider[];
}
/**
 * Accumulates streaming tool_use_input deltas into complete JSON strings,
 * then parses and returns the completed tool call.
 */
export declare class ToolCallAssembler {
    private buffers;
    startTool(id: string, name: string): void;
    appendInput(id: string, delta: string): void;
    complete(id: string): {
        id: string;
        name: string;
        input: JsonValue;
    } | null;
    hasPending(): boolean;
    pendingIds(): string[];
}
//# sourceMappingURL=provider.d.ts.map