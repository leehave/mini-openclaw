import React from "react";
import { render } from "ink";
import { App } from "./components/App.js";
export async function runInkRepl(opts) {
    const { agentRunner, sessionKey, systemPrompt } = opts;
    const { waitUntilExit } = render(React.createElement(App, { agentRunner: agentRunner, sessionKey: sessionKey, systemPrompt: systemPrompt }), {
        exitOnCtrlC: true,
    });
    await waitUntilExit();
}
//# sourceMappingURL=ink-repl.js.map