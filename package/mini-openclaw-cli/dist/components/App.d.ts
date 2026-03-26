import React from "react";
import type { AgentRunner } from "@mini-openclaw/core";
export type Message = {
    id: string;
    role: "user" | "assistant" | "system";
    content: string;
    timestamp: Date;
    isStreaming?: boolean;
};
type AppProps = {
    agentRunner: AgentRunner;
    sessionKey: string;
    systemPrompt?: string;
};
export declare function App({ agentRunner, sessionKey, systemPrompt }: AppProps): React.JSX.Element;
export {};
//# sourceMappingURL=App.d.ts.map