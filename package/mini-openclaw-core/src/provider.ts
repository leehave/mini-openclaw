import type { Message, AgentTool, AgentToolResult, JsonValue } from "@mini-openclaw/plugin-sdk";

// ─── Streaming delta emitted during agent turn ────────────────────────────────

export type AgentDelta =
  | { type: "text"; text: string }
  | { type: "tool_use_start"; id: string; name: string }
  | { type: "tool_use_input"; id: string; inputDelta: string }
  | { type: "tool_use_result"; id: string; result: AgentToolResult }
  | { type: "done"; stopReason: "end_turn" | "tool_use" | "max_tokens" | "stop" };

// ─── Provider interface ───────────────────────────────────────────────────────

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

// ─── Provider registry ────────────────────────────────────────────────────────

export class ProviderRegistry {
  private readonly providers = new Map<string, Provider>();

  register(provider: Provider): void {
    this.providers.set(provider.name, provider);
  }

  get(name: string): Provider | null {
    return this.providers.get(name) ?? null;
  }

  /** Resolve the right provider for a given model string */
  resolveForModel(model: string): Provider | null {
    // Exact provider name match first
    if (this.providers.has(model)) return this.providers.get(model)!;
    // Prefix matching
    for (const provider of this.providers.values()) {
      if (provider.modelPrefixes.some((prefix) => model.startsWith(prefix))) {
        return provider;
      }
    }
    // Fallback: return first registered provider
    const [first] = this.providers.values();
    return first ?? null;
  }

  list(): Provider[] {
    return Array.from(this.providers.values());
  }
}

// ─── Tool call assembler ─────────────────────────────────────────────────────

/**
 * Accumulates streaming tool_use_input deltas into complete JSON strings,
 * then parses and returns the completed tool call.
 */
export class ToolCallAssembler {
  private buffers = new Map<string, { name: string; inputBuffer: string }>();

  startTool(id: string, name: string): void {
    this.buffers.set(id, { name, inputBuffer: "" });
  }

  appendInput(id: string, delta: string): void {
    const entry = this.buffers.get(id);
    if (entry) entry.inputBuffer += delta;
  }

  complete(id: string): { id: string; name: string; input: JsonValue } | null {
    const entry = this.buffers.get(id);
    if (!entry) return null;
    this.buffers.delete(id);
    try {
      const input = JSON.parse(entry.inputBuffer) as JsonValue;
      return { id, name: entry.name, input };
    } catch {
      return { id, name: entry.name, input: {} };
    }
  }

  hasPending(): boolean {
    return this.buffers.size > 0;
  }

  pendingIds(): string[] {
    return Array.from(this.buffers.keys());
  }
}
