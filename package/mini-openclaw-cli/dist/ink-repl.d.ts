import type { AgentRunner } from "@mini-openclaw/core";
export type InkReplOptions = {
    agentRunner: AgentRunner;
    sessionKey: string;
    systemPrompt?: string;
};
export declare function runInkRepl(opts: InkReplOptions): Promise<void>;
//# sourceMappingURL=ink-repl.d.ts.map