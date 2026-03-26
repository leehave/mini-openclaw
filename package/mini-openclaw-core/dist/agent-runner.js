// ─── Compaction ───────────────────────────────────────────────────────────────
const COMPACTION_TOKEN_RATIO = 0.70; // compact when > 70% of max_tokens used
const COMPACTION_MAX_TOKENS = 4096;
const COMPACTION_THRESHOLD = Math.floor(COMPACTION_MAX_TOKENS * COMPACTION_TOKEN_RATIO);
// Rough token estimator: ~4 chars per token
function estimateTokens(messages) {
    return JSON.stringify(messages).length / 4;
}
// ─── Tool Registry ────────────────────────────────────────────────────────────
export class ToolRegistry {
    tools = new Map();
    register(tool) {
        this.tools.set(tool.name, tool);
    }
    unregister(name) {
        this.tools.delete(name);
    }
    get(name) {
        return this.tools.get(name) ?? null;
    }
    list() {
        return Array.from(this.tools.values());
    }
}
// ─── Agent Runner ─────────────────────────────────────────────────────────────
export class AgentRunner {
    opts;
    constructor(opts) {
        this.opts = opts;
    }
    async run(sessionKey, userText, overrides) {
        const { sessionStore, providerRegistry, authProfileStore, tools, defaultModel, defaultSystemPrompt, maxToolRounds = 10, onDelta: defaultOnDelta, signal: defaultSignal, } = this.opts;
        const onDelta = overrides?.onDelta ?? defaultOnDelta;
        const signal = overrides?.signal ?? defaultSignal;
        // Ensure session exists
        let session = await sessionStore.loadSession(sessionKey);
        if (!session) {
            session = await sessionStore.createSession(sessionKey, {
                model: defaultModel,
                systemPrompt: defaultSystemPrompt,
            });
        }
        const model = session.model ?? defaultModel;
        const systemPrompt = session.systemPrompt ?? defaultSystemPrompt;
        // Select auth profile (fails gracefully — model may not need API key for local providers)
        const providerName = providerRegistry.resolveForModel(model)?.name ?? "openai";
        const authProfile = authProfileStore.selectProfile(providerName);
        if (!authProfile) {
            throw new Error(`No auth profile found for provider: ${providerName}`);
        }
        // Append user message to transcript
        const userMessage = {
            role: "user",
            content: userText,
            createdAt: Date.now(),
        };
        await sessionStore.appendTurn(sessionKey, userMessage);
        // Load full transcript
        let messages = await sessionStore.loadTranscript(sessionKey);
        // Compaction check
        let compacted = false;
        if (estimateTokens(messages) > COMPACTION_THRESHOLD) {
            messages = await this.compact(messages, sessionKey, model, authProfile, sessionStore);
            compacted = true;
            session = await sessionStore.loadSession(sessionKey);
            const compactionCount = (session?.compactionCount ?? 0) + 1;
            await sessionStore.updateSession(sessionKey, { compactionCount });
        }
        const provider = providerRegistry.resolveForModel(model);
        if (!provider) {
            throw new Error(`No provider found for model: ${model}`);
        }
        // Agentic loop: run until end_turn or max tool rounds
        let totalText = "";
        let stopReason = "end_turn";
        let toolRound = 0;
        while (toolRound <= maxToolRounds) {
            const deltas = [];
            const toolCallBuffers = new Map();
            await provider.run({
                model,
                systemPrompt,
                messages,
                tools,
                signal,
                onDelta: (delta) => {
                    deltas.push(delta);
                    onDelta?.(delta);
                    if (delta.type === "text") {
                        totalText += delta.text;
                    }
                    else if (delta.type === "tool_use_start") {
                        toolCallBuffers.set(delta.id, { name: delta.name, inputBuffer: "" });
                    }
                    else if (delta.type === "tool_use_input") {
                        const buf = toolCallBuffers.get(delta.id);
                        if (buf)
                            buf.inputBuffer += delta.inputDelta;
                    }
                    else if (delta.type === "done") {
                        stopReason = delta.stopReason;
                    }
                },
            });
            // Build assistant message from deltas
            const textContent = totalText;
            const toolUseParts = Array.from(toolCallBuffers.entries()).map(([id, buf]) => ({
                type: "tool_use",
                id,
                name: buf.name,
                input: (() => {
                    try {
                        return JSON.parse(buf.inputBuffer);
                    }
                    catch {
                        return {};
                    }
                })(),
            }));
            const assistantContent = [];
            if (textContent)
                assistantContent.push({ type: "text", text: textContent });
            assistantContent.push(...toolUseParts);
            const assistantMessage = {
                role: "assistant",
                content: assistantContent.length === 1 && assistantContent[0]?.type === "text"
                    ? assistantContent[0].text
                    : assistantContent,
                createdAt: Date.now(),
            };
            await sessionStore.appendTurn(sessionKey, assistantMessage);
            messages = [...messages, assistantMessage];
            // If no tool calls, we're done
            if (toolUseParts.length === 0 || stopReason !== "tool_use")
                break;
            // Execute tool calls
            const toolResults = [];
            for (const toolCall of toolUseParts) {
                const tool = tools.find((t) => t.name === toolCall.name);
                let result;
                if (!tool) {
                    result = {
                        content: [{ type: "text", text: `Error: Unknown tool "${toolCall.name}"` }],
                    };
                }
                else {
                    try {
                        result = await tool.execute(toolCall.id, toolCall.input, signal);
                    }
                    catch (err) {
                        result = {
                            content: [
                                {
                                    type: "text",
                                    text: `Error executing tool "${toolCall.name}": ${err instanceof Error ? err.message : String(err)}`,
                                },
                            ],
                        };
                    }
                }
                onDelta?.({ type: "tool_use_result", id: toolCall.id, result });
                toolResults.push({
                    type: "tool_result",
                    tool_use_id: toolCall.id,
                    content: result.content,
                });
            }
            const toolResultMessage = {
                role: "user",
                content: toolResults,
                createdAt: Date.now(),
            };
            await sessionStore.appendTurn(sessionKey, toolResultMessage);
            messages = [...messages, toolResultMessage];
            toolRound++;
        }
        authProfileStore.markSuccess(authProfile.id);
        return {
            text: totalText,
            toolCallCount: toolRound,
            stopReason: stopReason,
            compacted,
        };
    }
    /**
     * Summarize old messages to reduce context window usage.
     * Keeps the last 10 messages verbatim, summarizes everything before.
     */
    async compact(messages, sessionKey, model, authProfile, sessionStore) {
        const KEEP_TAIL = 10;
        if (messages.length <= KEEP_TAIL)
            return messages;
        const toSummarize = messages.slice(0, messages.length - KEEP_TAIL);
        const tail = messages.slice(messages.length - KEEP_TAIL);
        const summaryPrompt = [
            "You are a context compaction assistant. Summarize the following conversation turns into a concise summary that preserves all important information, decisions made, and current state. Be thorough but concise.",
            "",
            "Conversation to summarize:",
            JSON.stringify(toSummarize, null, 2),
        ].join("\n");
        const provider = this.opts.providerRegistry.resolveForModel(model);
        if (!provider)
            return messages;
        let summaryText = "";
        await provider.run({
            model,
            messages: [{ role: "user", content: summaryPrompt }],
            tools: [],
            onDelta: (delta) => {
                if (delta.type === "text")
                    summaryText += delta.text;
            },
        });
        const compactedMessage = {
            role: "user",
            content: `[Conversation Summary - ${toSummarize.length} turns compacted]\n\n${summaryText}`,
            createdAt: Date.now(),
        };
        // Rewrite transcript: summary + tail
        const newMessages = [compactedMessage, ...tail];
        // Overwrite the transcript file by deleting and rewriting
        await sessionStore.deleteSession(sessionKey);
        await sessionStore.createSession(sessionKey);
        for (const msg of newMessages) {
            await sessionStore.appendTurn(sessionKey, msg);
        }
        return newMessages;
    }
}
//# sourceMappingURL=agent-runner.js.map