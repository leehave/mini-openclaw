import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
// ─── MCP Client Manager ───────────────────────────────────────────────────────
export class McpClientManager {
    sessions = new Map();
    async connect(name, config) {
        if (this.sessions.has(name)) {
            await this.disconnect(name);
        }
        const transport = new StdioClientTransport({
            command: config.command,
            args: config.args ?? [],
            env: config.env ? { ...process.env, ...config.env } : undefined,
        });
        const client = new Client({ name: "mini-openclaw-mcp", version: "0.1.0" }, { capabilities: {} });
        const session = {
            name,
            config,
            client,
            transport,
            connected: false,
            reconnectAttempts: 0,
        };
        await client.connect(transport);
        session.connected = true;
        this.sessions.set(name, session);
    }
    async listTools(name) {
        const session = this.getSession(name);
        const result = await session.client.listTools();
        return result.tools.map((t) => ({
            name: t.name,
            description: t.description,
            inputSchema: t.inputSchema,
        }));
    }
    async callTool(serverName, toolName, args) {
        const session = this.getSession(serverName);
        const result = await session.client.callTool({ name: toolName, arguments: args });
        return result;
    }
    async disconnect(name) {
        const session = this.sessions.get(name);
        if (!session)
            return;
        try {
            await session.client.close();
        }
        catch {
            // ignore disconnect errors
        }
        session.connected = false;
        this.sessions.delete(name);
    }
    async disconnectAll() {
        const names = Array.from(this.sessions.keys());
        await Promise.all(names.map((n) => this.disconnect(n)));
    }
    listServers() {
        return Array.from(this.sessions.keys());
    }
    isConnected(name) {
        return this.sessions.get(name)?.connected ?? false;
    }
    getSession(name) {
        const session = this.sessions.get(name);
        if (!session || !session.connected) {
            throw new Error(`MCP server not connected: ${name}`);
        }
        return session;
    }
}
// ─── MCP Tool Bridge ──────────────────────────────────────────────────────────
/**
 * Converts a list of MCP tools from a named server into AgentTool instances
 * that can be registered with AgentRunner.
 */
export function bridgeMcpToolsToAgent(manager, serverName, tools) {
    return tools.map((mcpTool) => ({
        name: `mcp__${serverName}__${mcpTool.name}`,
        label: `[MCP:${serverName}] ${mcpTool.name}`,
        description: mcpTool.description ?? `MCP tool: ${mcpTool.name} from ${serverName}`,
        parameters: mcpTool.inputSchema,
        async execute(_toolCallId, args) {
            try {
                const result = await manager.callTool(serverName, mcpTool.name, args);
                const content = result.content.map((c) => {
                    if (c.type === "text") {
                        return { type: "text", text: c.text };
                    }
                    return { type: "text", text: `[image: ${c.mimeType}]` };
                });
                if (result.isError) {
                    return { content: [{ type: "text", text: `MCP tool error: ${JSON.stringify(content)}` }] };
                }
                return { content };
            }
            catch (err) {
                return {
                    content: [
                        {
                            type: "text",
                            text: `Error calling MCP tool ${mcpTool.name}: ${err instanceof Error ? err.message : String(err)}`,
                        },
                    ],
                };
            }
        },
    }));
}
// ─── Connect all servers and return bridged tools ─────────────────────────────
export async function loadMcpServers(manager, servers) {
    const allTools = [];
    for (const [name, config] of Object.entries(servers)) {
        try {
            await manager.connect(name, config);
            const tools = await manager.listTools(name);
            const bridged = bridgeMcpToolsToAgent(manager, name, tools);
            allTools.push(...bridged);
            console.log(`MCP: Connected to "${name}" — ${tools.length} tools`);
        }
        catch (err) {
            console.warn(`MCP: Failed to connect to "${name}": ${err instanceof Error ? err.message : String(err)}`);
        }
    }
    return allTools;
}
//# sourceMappingURL=client.js.map