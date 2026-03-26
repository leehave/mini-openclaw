// ─── Provider registry ────────────────────────────────────────────────────────
export class ProviderRegistry {
    providers = new Map();
    register(provider) {
        this.providers.set(provider.name, provider);
    }
    get(name) {
        return this.providers.get(name) ?? null;
    }
    /** Resolve the right provider for a given model string */
    resolveForModel(model) {
        // Exact provider name match first
        if (this.providers.has(model))
            return this.providers.get(model);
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
    list() {
        return Array.from(this.providers.values());
    }
}
// ─── Tool call assembler ─────────────────────────────────────────────────────
/**
 * Accumulates streaming tool_use_input deltas into complete JSON strings,
 * then parses and returns the completed tool call.
 */
export class ToolCallAssembler {
    buffers = new Map();
    startTool(id, name) {
        this.buffers.set(id, { name, inputBuffer: "" });
    }
    appendInput(id, delta) {
        const entry = this.buffers.get(id);
        if (entry)
            entry.inputBuffer += delta;
    }
    complete(id) {
        const entry = this.buffers.get(id);
        if (!entry)
            return null;
        this.buffers.delete(id);
        try {
            const input = JSON.parse(entry.inputBuffer);
            return { id, name: entry.name, input };
        }
        catch {
            return { id, name: entry.name, input: {} };
        }
    }
    hasPending() {
        return this.buffers.size > 0;
    }
    pendingIds() {
        return Array.from(this.buffers.keys());
    }
}
//# sourceMappingURL=provider.js.map