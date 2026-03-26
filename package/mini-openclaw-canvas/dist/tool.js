import open from "open";
/**
 * Creates an AgentTool that lets the AI render a canvas layout
 * and optionally open the browser.
 */
export function createCanvasTool(opts) {
    const { canvasServer, autoOpen = false } = opts;
    return {
        name: "canvas_render",
        label: "Canvas",
        description: "Render a visual layout in the Canvas browser window. " +
            "Supports widgets: text, button, input, markdown, divider, group.",
        parameters: {
            type: "object",
            properties: {
                sessionKey: { type: "string", description: "Session key to render canvas for" },
                widgets: {
                    type: "array",
                    description: "Array of widget objects to render",
                    items: {
                        type: "object",
                        properties: {
                            id: { type: "string" },
                            kind: { type: "string", enum: ["text", "button", "input", "markdown", "divider", "group"] },
                            label: { type: "string" },
                            value: { type: "string" },
                        },
                        required: ["id", "kind"],
                    },
                },
                openBrowser: { type: "boolean", description: "Open the canvas in the browser (default: false)" },
            },
            required: ["sessionKey", "widgets"],
        },
        async execute(_toolCallId, args) {
            const sessionKey = args["sessionKey"];
            const widgetsRaw = args["widgets"];
            const openBrowserArg = args["openBrowser"];
            const shouldOpen = openBrowserArg ?? autoOpen;
            if (!sessionKey || !Array.isArray(widgetsRaw)) {
                return { content: [{ type: "text", text: "Error: sessionKey and widgets are required" }] };
            }
            const widgets = widgetsRaw;
            const layout = { widgets, version: Date.now() };
            canvasServer.broadcast(sessionKey, layout);
            if (shouldOpen) {
                const url = `http://127.0.0.1:${canvasServer.port}/?session=${encodeURIComponent(sessionKey)}`;
                await open(url);
            }
            return {
                content: [
                    {
                        type: "text",
                        text: `Canvas rendered: ${widgets.length} widget(s) for session "${sessionKey}"${shouldOpen ? " (browser opened)" : ""}`,
                    },
                ],
            };
        },
    };
}
//# sourceMappingURL=tool.js.map