import Anthropic from "@anthropic-ai/sdk";
import { ToolCallAssembler } from "./provider.js";
function buildAnthropicTools(tools) {
    return tools.map((t) => ({
        name: t.name,
        description: t.description,
        input_schema: {
            type: "object",
            ...t.parameters,
        },
    }));
}
function buildAnthropicMessages(messages) {
    const result = [];
    for (const msg of messages) {
        if (msg.role === "system")
            continue; // handled as system param
        if (msg.role === "user" || msg.role === "assistant" || msg.role === "tool") {
            const role = msg.role === "tool" ? "user" : msg.role;
            const content = msg.content;
            if (typeof content === "string") {
                result.push({ role, content });
            }
            else if (Array.isArray(content)) {
                const anthropicContent = [];
                for (const c of content) {
                    if (c.type === "text") {
                        anthropicContent.push({ type: "text", text: c.text });
                    }
                    else if (c.type === "tool_use") {
                        anthropicContent.push({
                            type: "tool_use",
                            id: c.id,
                            name: c.name,
                            input: c.input,
                        });
                    }
                    else if (c.type === "tool_result") {
                        anthropicContent.push({
                            type: "tool_result",
                            tool_use_id: c.tool_use_id,
                            content: c.content
                                .filter((r) => r.type === "text")
                                .map((r) => ({ type: "text", text: r.type === "text" ? r.text : "" })),
                        });
                    }
                }
                result.push({ role, content: anthropicContent });
            }
            else if (content && typeof content === "object") {
                // Single content block
                if (content.type === "text") {
                    result.push({ role, content: content.text });
                }
            }
        }
    }
    return result;
}
export class AnthropicProvider {
    name = "anthropic";
    modelPrefixes = ["claude-"];
    client;
    constructor(apiKey) {
        this.client = new Anthropic({ apiKey });
    }
    async run(opts) {
        const { model, systemPrompt, messages, tools, signal, maxTokens, temperature, onDelta } = opts;
        const assembler = new ToolCallAssembler();
        // Extract system prompt from messages if not provided explicitly
        const extractedSystem = messages
            .filter((m) => m.role === "system")
            .map((m) => (typeof m.content === "string" ? m.content : ""))
            .join("\n");
        const systemContent = (systemPrompt ?? extractedSystem) || undefined;
        const stream = this.client.messages.stream({
            model,
            system: systemContent,
            messages: buildAnthropicMessages(messages),
            tools: tools.length > 0 ? buildAnthropicTools(tools) : undefined,
            max_tokens: maxTokens ?? 4096,
            temperature: temperature,
        });
        if (signal) {
            signal.addEventListener("abort", () => stream.abort(), { once: true });
        }
        for await (const event of stream) {
            if (event.type === "content_block_start") {
                if (event.content_block.type === "tool_use") {
                    const block = event.content_block;
                    assembler.startTool(block.id, block.name);
                    onDelta({ type: "tool_use_start", id: block.id, name: block.name });
                }
            }
            else if (event.type === "content_block_delta") {
                const delta = event.delta;
                if (delta.type === "text_delta") {
                    onDelta({ type: "text", text: delta.text });
                }
                else if (delta.type === "input_json_delta") {
                    assembler.appendInput(event.index.toString(), delta.partial_json);
                    onDelta({ type: "tool_use_input", id: event.index.toString(), inputDelta: delta.partial_json });
                }
            }
            else if (event.type === "content_block_stop") {
                // Check if this was a tool_use block
                const toolCallId = event.index.toString();
                if (assembler["buffers"].has(toolCallId)) {
                    // Will be handled in tool execution phase
                }
            }
            else if (event.type === "message_stop") {
                const finalMessage = await stream.finalMessage();
                const stopReason = finalMessage.stop_reason;
                onDelta({ type: "done", stopReason: stopReason ?? "end_turn" });
            }
        }
    }
}
//# sourceMappingURL=provider-anthropic.js.map