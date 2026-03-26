import type { AgentTool } from "@mini-openclaw/plugin-sdk";
import type { CanvasServer } from "./server.js";
/**
 * Creates an AgentTool that lets the AI render a canvas layout
 * and optionally open the browser.
 */
export declare function createCanvasTool(opts: {
    canvasServer: CanvasServer;
    autoOpen?: boolean;
}): AgentTool;
//# sourceMappingURL=tool.d.ts.map