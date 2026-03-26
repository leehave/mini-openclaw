import crypto from "node:crypto";
import { WebSocket } from "ws";
import type {
  GatewayRpcClient,
  RpcMethod,
  RpcRequest,
  RpcResponse,
  JsonValue,
} from "@mini-openclaw/plugin-sdk";

type NotificationHandler = (params: JsonValue) => void;

export type GatewayClientOptions = {
  port: number;
  token: string;
  /** Timeout per RPC call in ms (default 30_000) */
  callTimeoutMs?: number;
};

export function createGatewayRpcClient(opts: GatewayClientOptions): GatewayRpcClient {
  const { port, token, callTimeoutMs = 30_000 } = opts;
  const url = `ws://127.0.0.1:${port}?token=${token}`;

  let ws: WebSocket | null = null;
  const pending = new Map<
    string | number,
    { resolve: (v: JsonValue) => void; reject: (e: Error) => void; timeoutId: NodeJS.Timeout }
  >();
  const notificationHandlers = new Map<string, Set<NotificationHandler>>();

  function connect(): WebSocket {
    if (ws && ws.readyState === WebSocket.OPEN) return ws;
    const socket = new WebSocket(url);

    socket.on("message", (raw: import("ws").RawData) => {
      const msg = JSON.parse(raw.toString()) as RpcResponse | { jsonrpc: "2.0"; method: string; params: JsonValue };

      // Notification (no id)
      if (!("id" in msg) && "method" in msg) {
        const handlers = notificationHandlers.get(msg.method);
        if (handlers) {
          for (const h of handlers) h(msg.params ?? null);
        }
        return;
      }

      // Response
      const response = msg as RpcResponse;
      const waiter = pending.get(response.id);
      if (!waiter) return;
      clearTimeout(waiter.timeoutId);
      pending.delete(response.id);

      if ("error" in response) {
        waiter.reject(new Error(response.error.message));
      } else {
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
    call<T = JsonValue>(method: RpcMethod, params?: JsonValue): Promise<T> {
      return new Promise<T>((resolve, reject) => {
        const socket = connect();
        const id = crypto.randomUUID();
        const request: RpcRequest = { jsonrpc: "2.0", id, method, params };

        const timeoutId = setTimeout(() => {
          pending.delete(id);
          reject(new Error(`RPC timeout: ${method}`));
        }, callTimeoutMs);

        pending.set(id, {
          resolve: (v) => resolve(v as T),
          reject,
          timeoutId,
        });

        const send = (): void => socket.send(JSON.stringify(request));

        if (socket.readyState === WebSocket.OPEN) {
          send();
        } else {
          socket.once("open", send);
        }
      });
    },

    notify(method: string, params?: JsonValue): void {
      const socket = connect();
      const notification = { jsonrpc: "2.0", method, params };
      const send = (): void => socket.send(JSON.stringify(notification));
      if (socket.readyState === WebSocket.OPEN) {
        send();
      } else {
        socket.once("open", send);
      }
    },

    onNotification(method: string, handler: NotificationHandler): () => void {
      let handlers = notificationHandlers.get(method);
      if (!handlers) {
        handlers = new Set();
        notificationHandlers.set(method, handlers);
      }
      handlers.add(handler);
      return () => {
        handlers?.delete(handler);
        if (handlers?.size === 0) notificationHandlers.delete(method);
      };
    },

    close(): void {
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
