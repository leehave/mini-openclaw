import OpenAI from "openai";
import { ToolCallAssembler } from "./provider.js";
const DEEPSEEK_BASE_URL = "https://api.deepseek.com";
function buildDeepSeekTools(tools) {
    return tools.map((t) => ({
        type: "function",
        function: {
            name: t.name,
            description: t.description,
            parameters: t.parameters,
        },
    }));
}
function buildDeepSeekMessages(messages, systemPrompt) {
    const result = [];
    if (systemPrompt) {
        result.push({ role: "system", content: systemPrompt });
    }
    for (const msg of messages) {
        if (msg.role === "system") {
            if (!systemPrompt)
                result.push({ role: "system", content: typeof msg.content === "string" ? msg.content : "" });
            continue;
        }
        const content = msg.content;
        if (msg.role === "user") {
            if (typeof content === "string") {
                result.push({ role: "user", content });
            }
            else if (Array.isArray(content)) {
                // Handle tool results as tool messages
                for (const c of content) {
                    if (c.type === "tool_result") {
                        const textContent = c.content
                            .filter((r) => r.type === "text")
                            .map((r) => (r.type === "text" ? r.text : ""))
                            .join("\n");
                        result.push({
                            role: "tool",
                            tool_call_id: c.tool_use_id,
                            content: textContent,
                        });
                    }
                }
            }
        }
        else if (msg.role === "assistant") {
            if (typeof content === "string") {
                result.push({ role: "assistant", content });
            }
            else if (Array.isArray(content)) {
                const textParts = content.filter((c) => c.type === "text");
                const toolUseParts = content.filter((c) => c.type === "tool_use");
                result.push({
                    role: "assistant",
                    content: textParts.map((c) => (c.type === "text" ? c.text : "")).join("") || null,
                    tool_calls: toolUseParts.length > 0
                        ? toolUseParts
                            .filter((c) => c.type === "tool_use")
                            .map((c) => {
                            if (c.type !== "tool_use")
                                return null;
                            return {
                                id: c.id,
                                type: "function",
                                function: {
                                    name: c.name,
                                    arguments: JSON.stringify(c.input),
                                },
                            };
                        })
                            .filter(Boolean)
                        : undefined,
                });
            }
        }
    }
    return result;
}
export class DeepSeekProvider {
    name = "deepseek";
    modelPrefixes = ["deepseek-"];
    client;
    constructor(apiKey) {
        this.client = new OpenAI({
            apiKey,
            baseURL: DEEPSEEK_BASE_URL
        });
    }
    async run(opts) {
        const { model, systemPrompt, messages, tools, signal, maxTokens, temperature, onDelta } = opts;
        const assembler = new ToolCallAssembler();
        const stream = await this.client.chat.completions.create({
            model,
            messages: buildDeepSeekMessages(messages, systemPrompt),
            tools: tools.length > 0 ? buildDeepSeekTools(tools) : undefined,
            max_tokens: maxTokens,
            temperature,
            stream: true,
        }, { signal });
        for await (const chunk of stream) {
            const choice = chunk.choices[0];
            if (!choice)
                continue;
            const delta = choice.delta;
            if (delta.content) {
                onDelta({ type: "text", text: delta.content });
            }
            if (delta.tool_calls) {
                for (const tc of delta.tool_calls) {
                    if (tc.id && tc.function?.name) {
                        assembler.startTool(tc.id, tc.function.name);
                        onDelta({ type: "tool_use_start", id: tc.id, name: tc.function.name });
                    }
                    if (tc.id && tc.function?.arguments) {
                        assembler.appendInput(tc.id, tc.function.arguments);
                        onDelta({ type: "tool_use_input", id: tc.id, inputDelta: tc.function.arguments });
                    }
                }
            }
            if (choice.finish_reason) {
                const stopReason = choice.finish_reason === "tool_calls"
                    ? "tool_use"
                    : choice.finish_reason === "length"
                        ? "max_tokens"
                        : "end_turn";
                onDelta({ type: "done", stopReason });
            }
        }
    }
}
//# sourceMappingURL=provider-deepseek.js.map