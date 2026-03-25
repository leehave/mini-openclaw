import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import type { AgentTool, AgentToolResult, ToolParameters, JsonValue } from "@mini-openclaw/plugin-sdk";

// ─── Types ────────────────────────────────────────────────────────────────────

export type McpServerConfig = {
  command: string;
  args?: string[];
  env?: Record<string, string>;
};

export type McpTool = {
  name: string;
  description?: string;
  inputSchema: Record<string, JsonValue>;
};

export type McpToolResult = {
  content: Array<{ type: "text"; text: string } | { type: "image"; data: string; mimeType: string }>;
  isError?: boolean;
};

type McpClientSession = {
  name: string;
  config: McpServerConfig;
  client: Client;
  transport: StdioClientTransport;
  connected: boolean;
  reconnectAttempts: number;
};

// ─── MCP Client Manager ───────────────────────────────────────────────────────

export class McpClientManager {
  private readonly sessions = new Map<string, McpClientSession>();

  async connect(name: string, config: McpServerConfig): Promise<void> {
    if (this.sessions.has(name)) {
      await this.disconnect(name);
    }

    const transport = new StdioClientTransport({
      command: config.command,
      args: config.args ?? [],
      env: config.env ? { ...process.env, ...config.env } as Record<string, string> : undefined,
    });

    const client = new Client({ name: "mini-openclaw-mcp", version: "0.1.0" }, { capabilities: {} });

    const session: McpClientSession = {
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

  async listTools(name: string): Promise<McpTool[]> {
    const session = this.getSession(name);
    const result = await session.client.listTools();
    return result.tools.map((t: { name: string; description?: string; inputSchema: unknown }) => ({
      name: t.name,
      description: t.description,
      inputSchema: t.inputSchema as Record<string, JsonValue>,
    }));
  }

  async callTool(serverName: string, toolName: string, args: ToolParameters): Promise<McpToolResult> {
    const session = this.getSession(serverName);
    const result = await session.client.callTool({ name: toolName, arguments: args as Record<string, unknown> });
    return result as McpToolResult;
  }

  async disconnect(name: string): Promise<void> {
    const session = this.sessions.get(name);
    if (!session) return;
    try {
      await session.client.close();
    } catch {
      // ignore disconnect errors
    }
    session.connected = false;
    this.sessions.delete(name);
  }

  async disconnectAll(): Promise<void> {
    const names = Array.from(this.sessions.keys());
    await Promise.all(names.map((n) => this.disconnect(n)));
  }

  listServers(): string[] {
    return Array.from(this.sessions.keys());
  }

  isConnected(name: string): boolean {
    return this.sessions.get(name)?.connected ?? false;
  }

  private getSession(name: string): McpClientSession {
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
export function bridgeMcpToolsToAgent(
  manager: McpClientManager,
  serverName: string,
  tools: McpTool[],
): AgentTool[] {
  return tools.map((mcpTool): AgentTool => ({
    name: `mcp__${serverName}__${mcpTool.name}`,
    label: `[MCP:${serverName}] ${mcpTool.name}`,
    description: mcpTool.description ?? `MCP tool: ${mcpTool.name} from ${serverName}`,
    parameters: mcpTool.inputSchema,

    async execute(
      _toolCallId: string,
      args: ToolParameters,
    ): Promise<AgentToolResult> {
      try {
        const result = await manager.callTool(serverName, mcpTool.name, args);

        const content: AgentToolResult["content"] = result.content.map((c) => {
          if (c.type === "text") {
            return { type: "text" as const, text: c.text };
          }
          return { type: "text" as const, text: `[image: ${c.mimeType}]` };
        });

        if (result.isError) {
          return { content: [{ type: "text", text: `MCP tool error: ${JSON.stringify(content)}` }] };
        }

        return { content };
      } catch (err) {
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

export async function loadMcpServers(
  manager: McpClientManager,
  servers: Record<string, McpServerConfig>,
): Promise<AgentTool[]> {
  const allTools: AgentTool[] = [];

  for (const [name, config] of Object.entries(servers)) {
    try {
      await manager.connect(name, config);
      const tools = await manager.listTools(name);
      const bridged = bridgeMcpToolsToAgent(manager, name, tools);
      allTools.push(...bridged);
      console.log(`MCP: Connected to "${name}" — ${tools.length} tools`);
    } catch (err) {
      console.warn(`MCP: Failed to connect to "${name}": ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  return allTools;
}
