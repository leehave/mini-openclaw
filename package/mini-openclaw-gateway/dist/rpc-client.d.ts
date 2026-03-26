import type { GatewayRpcClient } from "@mini-openclaw/plugin-sdk";
export type GatewayClientOptions = {
    port: number;
    token: string;
    /** Timeout per RPC call in ms (default 30_000) */
    callTimeoutMs?: number;
};
export declare function createGatewayRpcClient(opts: GatewayClientOptions): GatewayRpcClient;
//# sourceMappingURL=rpc-client.d.ts.map