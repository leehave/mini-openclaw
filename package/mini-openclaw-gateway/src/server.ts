import { createServer, type IncomingMessage } from "node:http";
import { EventEmitter } from "node:events";
import { WebSocketServer, WebSocket, type RawData } from "ws";
import type { SessionStore, JsonValue, RpcRequest, RpcResponse } from "@mini-openclaw/plugin-sdk";
import type { RpcHandlerContext } from "./types.js";
import { rpcHandlers } from "./rpc-handlers.js";
import { createApprovalStore } from "./approval-store.js";
import { createSystemEventBus } from "./system-event-bus.js";
import { createCanvasManager } from "./canvas-manager.js";
import { ensureGatewayToken, resolveGatewayPort } from "./config.js";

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

export function createGatewayServer(opts: GatewayOptions): GatewayServer {
  const port = opts.port ?? resolveGatewayPort();
  const token = opts.token ?? ensureGatewayToken();
  const emitter = new EventEmitter();

  const approvalStore = createApprovalStore();
  const systemEventBus = createSystemEventBus();
  const canvasManager = createCanvasManager();

  const handlerCtx: RpcHandlerContext = {
    sessionStore: opts.sessionStore,
    approvalStore,
    systemEventBus,
    canvasManager,
  };

  const httpServer = createServer((req, res) => {
    // Health check
    if (req.method === "GET" && req.url === "/health") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, version: "0.1.0" }));
      return;
    }

    // Webhook channel: POST /webhook/:channelId
    if (req.method === "POST" && req.url?.startsWith("/webhook/")) {
      const channelId = req.url.slice("/webhook/".length);
      let body = "";
      req.on("data", (chunk: Buffer) => {
        body += chunk.toString();
      });
      req.on("end", () => {
        try {
          const payload = JSON.parse(body) as {
            text: string;
            from?: string;
            sessionKey?: string;
            metadata?: Record<string, JsonValue>;
          };
          const sessionKey = payload.sessionKey ?? channelId;
          emitter.emit("webhook", { channelId, sessionKey, ...payload });
          res.writeHead(202, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ ok: true, sessionKey }));
        } catch {
          res.writeHead(400, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: "Invalid JSON body" }));
        }
      });
      return;
    }

    res.writeHead(404);
    res.end();
  });

  const wss = new WebSocketServer({ server: httpServer });

  wss.on("connection", (ws: WebSocket, req: IncomingMessage) => {
    // Bearer token auth from query string or Authorization header
    const url = new URL(req.url ?? "/", `http://localhost:${port}`);
    const queryToken = url.searchParams.get("token");
    const authHeader = req.headers["authorization"] ?? "";
    const bearerToken = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7)
      : null;
    const clientToken = queryToken ?? bearerToken ?? "";

    if (clientToken !== token) {
      ws.close(4001, "Unauthorized");
      return;
    }

    ws.on("message", async (raw: RawData) => {
      let request: RpcRequest;
      try {
        request = JSON.parse(raw.toString()) as RpcRequest;
      } catch {
        sendError(ws, null, -32700, "Parse error");
        return;
      }

      const { id, method, params } = request;
      const handler = rpcHandlers.get(method);

      if (!handler) {
        sendError(ws, id, -32601, `Method not found: ${method}`);
        return;
      }

      try {
        const result = await handler(params ?? null, handlerCtx);
        const response: RpcResponse = { jsonrpc: "2.0", id, result };
        send(ws, response);
        emitter.emit("rpc", { method, params, result });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Internal error";
        sendError(ws, id, -32603, msg);
      }
    });

    ws.on("error", () => {
      // suppress unhandled WS errors
    });
  });

  function send(ws: WebSocket, payload: unknown): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  function sendError(
    ws: WebSocket,
    id: string | number | null | undefined,
    code: number,
    message: string,
  ): void {
    send(ws, {
      jsonrpc: "2.0",
      id: id ?? null,
      error: { code, message },
    });
  }

  return {
    port,
    token,
    eventEmitter: emitter,

    start() {
      return new Promise<void>((resolve, reject) => {
        httpServer.once("error", reject);
        httpServer.listen(port, "127.0.0.1", () => {
          httpServer.removeListener("error", reject);
          resolve();
        });
      });
    },

    stop() {
      return new Promise<void>((resolve) => {
        wss.close(() => {
          httpServer.close(() => resolve());
        });
      });
    },
  };
}
