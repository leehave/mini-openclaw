import { EventEmitter } from "node:events";
import type { SessionStore } from "@mini-openclaw/plugin-sdk";
export type GatewayServer = {
    start(): Promise<void>;
    stop(): Promise<void>;
    port: number;
    token: string;
    eventEmitter: EventEmitter;
};
export type GatewayOptions = {
    port?: number;
    token?: string;
    sessionStore: SessionStore;
};
export declare function createGatewayServer(opts: GatewayOptions): GatewayServer;
//# sourceMappingURL=server.d.ts.map