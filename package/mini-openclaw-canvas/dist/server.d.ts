import type { CanvasLayout, CanvasEvent } from "@mini-openclaw/plugin-sdk";
export type CanvasServerOptions = {
    port?: number;
    /** Called when a browser event arrives */
    onEvent?: (event: CanvasEvent) => void;
};
export type CanvasServer = {
    start(): Promise<void>;
    stop(): Promise<void>;
    port: number;
    /** Push a layout update to all connected browsers for a session */
    broadcast(sessionKey: string, layout: CanvasLayout): void;
};
export declare function createCanvasServer(opts?: CanvasServerOptions): CanvasServer;
//# sourceMappingURL=server.d.ts.map