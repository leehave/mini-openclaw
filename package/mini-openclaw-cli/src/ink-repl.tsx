import React from "react";
import { render } from "ink";
import { App } from "./components/App.js";
import type { AgentRunner } from "@mini-openclaw/core";

export type InkReplOptions = {
  agentRunner: AgentRunner;
  sessionKey: string;
  systemPrompt?: string;
};

export async function runInkRepl(opts: InkReplOptions): Promise<void> {
  const { agentRunner, sessionKey, systemPrompt } = opts;

  const { waitUntilExit } = render(
    <App
      agentRunner={agentRunner}
      sessionKey={sessionKey}
      systemPrompt={systemPrompt}
    />,
    {
      exitOnCtrlC: true,
    }
  );

  await waitUntilExit();
}
