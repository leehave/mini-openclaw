import type { AgentRunner } from "@mini-openclaw/core";
export type CliChannelOptions = {
    agentRunner: AgentRunner;
    sessionKey: string;
    systemPrompt?: string;
};
export declare function runCliRepl(opts: CliChannelOptions): Promise<void>;
//# sourceMappingURL=repl.d.ts.map