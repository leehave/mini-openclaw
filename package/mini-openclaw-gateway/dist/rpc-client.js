import crypto from "node:crypto";
import { WebSocket } from "ws";
export function createGatewayRpcClient(opts) {
    const { port, token, callTimeoutMs = 30_000 } = opts;
    const url = `ws://127.0.0.1:${port}?token=${token}`;
    let ws = null;
    const pending = new Map();
    const notificationHandlers = new Map();
    function connect() {
        if (ws && ws.readyState === WebSocket.OPEN)
            return ws;
        const socket = new WebSocket(url);
        socket.on("message", (raw) => {
            const msg = JSON.parse(raw.toString());
            // Notification (no id)
            if (!("id" in msg) && "method" in msg) {
                const handlers = notificationHandlers.get(msg.method);
                if (handlers) {
                    for (const h of handlers)
                        h(msg.params ?? null);
                }
                return;
            }
            // Response
            const response = msg;
            const waiter = pending.get(response.id);
            if (!waiter)
                return;
            clearTimeout(waiter.timeoutId);
            pending.delete(response.id);
            if ("error" in response) {
                waiter.reject(new Error(response.error.message));
            }
            else {
                waiter.resolve(response.result);
            }
        });
        socket.on("error", () => {
            // reconnect on next call
        });
        socket.on("close", () => {
            ws = null;
        });
        ws = socket;
        return socket;
    }
    return {
        call(method, params) {
            return new Promise((resolve, reject) => {
                const socket = connect();
                const id = crypto.randomUUID();
                const request = { jsonrpc: "2.0", id, method, params };
                const timeoutId = setTimeout(() => {
                    pending.delete(id);
                    reject(new Error(`RPC timeout: ${method}`));
                }, callTimeoutMs);
                pending.set(id, {
                    resolve: (v) => resolve(v),
                    reject,
                    timeoutId,
                });
                const send = () => socket.send(JSON.stringify(request));
                if (socket.readyState === WebSocket.OPEN) {
                    send();
                }
                else {
                    socket.once("open", send);
                }
            });
        },
        notify(method, params) {
            const socket = connect();
            const notification = { jsonrpc: "2.0", method, params };
            const send = () => socket.send(JSON.stringify(notification));
            if (socket.readyState === WebSocket.OPEN) {
                send();
            }
            else {
                socket.once("open", send);
            }
        },
        onNotification(method, handler) {
            let handlers = notificationHandlers.get(method);
            if (!handlers) {
                handlers = new Set();
                notificationHandlers.set(method, handlers);
            }
            handlers.add(handler);
            return () => {
                handlers?.delete(handler);
                if (handlers?.size === 0)
                    notificationHandlers.delete(method);
            };
        },
        close() {
            ws?.close();
            ws = null;
            for (const [, waiter] of pending) {
                clearTimeout(waiter.timeoutId);
                waiter.reject(new Error("Gateway client closed"));
            }
            pending.clear();
        },
    };
}
//# sourceMappingURL=rpc-client.js.map