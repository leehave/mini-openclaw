import type { RpcMethod, RpcRequest, RpcResponse, RpcNotification, JsonValue, SessionStore, ExecApprovalDecision, ExecApprovalRequest, CronJob, CanvasLayout, CanvasEvent } from "@mini-openclaw/plugin-sdk";
export type PendingCall = {
    resolve: (value: JsonValue) => void;
    reject: (err: Error) => void;
    timeoutId: NodeJS.Timeout;
};
export type RpcHandler = (params: JsonValue, context: RpcHandlerContext) => Promise<JsonValue>;
export type RpcHandlerContext = {
    sessionStore: SessionStore;
    approvalStore: ApprovalStore;
    systemEventBus: SystemEventBus;
    canvasManager: CanvasManager;
};
export interface ApprovalStore {
    register(request: ExecApprovalRequest): void;
    get(approvalId: string): ExecApprovalRequest | null;
    resolve(approvalId: string, decision: ExecApprovalDecision): boolean;
    waitForDecision(approvalId: string, timeoutMs?: number): Promise<ExecApprovalDecision | null>;
    list(): ExecApprovalRequest[];
}
export type SystemEventSubscriber = (event: SystemEvent) => void;
export interface SystemEvent {
    text: string;
    sessionKey: string;
    contextKey?: string;
    createdAt: number;
}
export interface SystemEventBus {
    enqueue(text: string, opts: {
        sessionKey: string;
        contextKey?: string;
    }): void;
    subscribe(sessionKey: string, handler: SystemEventSubscriber): () => void;
    drain(sessionKey: string): SystemEvent[];
}
export type CanvasEventSubscriber = (event: CanvasEvent) => void;
export interface CanvasManager {
    setLayout(sessionKey: string, layout: CanvasLayout): void;
    getLayout(sessionKey: string): CanvasLayout | null;
    pushEvent(event: CanvasEvent): void;
    onEvent(sessionKey: string, handler: CanvasEventSubscriber): () => void;
    broadcast(sessionKey: string, layout: CanvasLayout): void;
}
export type { RpcMethod, RpcRequest, RpcResponse, RpcNotification, JsonValue, ExecApprovalDecision, ExecApprovalRequest, CronJob, CanvasLayout, CanvasEvent, };
//# sourceMappingURL=types.d.ts.map