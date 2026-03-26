import type { AgentTool, ToolParameters, JsonValue } from "@mini-openclaw/plugin-sdk";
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
    content: Array<{
        type: "text";
        text: string;
    } | {
        type: "image";
        data: string;
        mimeType: string;
    }>;
    isError?: boolean;
};
export declare class McpClientManager {
    private readonly sessions;
    connect(name: string, config: McpServerConfig): Promise<void>;
    listTools(name: string): Promise<McpTool[]>;
    callTool(serverName: string, toolName: string, args: ToolParameters): Promise<McpToolResult>;
    disconnect(name: string): Promise<void>;
    disconnectAll(): Promise<void>;
    listServers(): string[];
    isConnected(name: string): boolean;
    private getSession;
}
/**
 * Converts a list of MCP tools from a named server into AgentTool instances
 * that can be registered with AgentRunner.
 */
export declare function bridgeMcpToolsToAgent(manager: McpClientManager, serverName: string, tools: McpTool[]): AgentTool[];
export declare function loadMcpServers(manager: McpClientManager, servers: Record<string, McpServerConfig>): Promise<AgentTool[]>;
//# sourceMappingURL=client.d.ts.map