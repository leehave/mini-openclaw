export type MiniOpenClawConfig = {
    defaultModel: string;
    defaultProvider: string;
    systemPrompt?: string;
    gateway: {
        port: number;
        token?: string;
    };
    exec: {
        security: "deny" | "allowlist" | "full";
        ask: "off" | "on-miss" | "always";
    };
    mcp?: {
        servers: Record<string, {
            command: string;
            args?: string[];
            env?: Record<string, string>;
        }>;
    };
};
export declare function loadConfig(): MiniOpenClawConfig;
export declare function saveConfig(config: MiniOpenClawConfig): void;
export declare function setConfigKey(key: string, value: string): void;
//# sourceMappingURL=config.d.ts.map