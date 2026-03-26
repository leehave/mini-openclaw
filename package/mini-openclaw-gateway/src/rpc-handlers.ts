import type { JsonValue } from "@mini-openclaw/plugin-sdk";
import type { RpcHandler, RpcHandlerContext } from "./types.js";

// Typed helper to safely read string params
function asString(v: JsonValue, field: string): string {
  if (typeof v !== "string") throw new Error(`Expected string for ${field}`);
  return v;
}

function asRecord(v: JsonValue): Record<string, JsonValue> {
  if (typeof v !== "object" || v === null || Array.isArray(v))
    throw new Error("Expected object params");
  return v as Record<string, JsonValue>;
}

// ─── session.create ──────────────────────────────────────────────────────────

export const sessionCreate: RpcHandler = async (params, ctx) => {
  const p = asRecord(params as JsonValue);
  const sessionKey = asString(p["sessionKey"] as JsonValue, "sessionKey");
  const record = await ctx.sessionStore.createSession(sessionKey, {
    model: typeof p["model"] === "string" ? p["model"] : undefined,
    systemPrompt: typeof p["systemPrompt"] === "string" ? p["systemPrompt"] : undefined,
  });
  return record as unknown as JsonValue;
};

// ─── session.load ─────────────────────────────────────────────────────────────

export const sessionLoad: RpcHandler = async (params, ctx) => {
  const p = asRecord(params as JsonValue);
  const sessionKey = asString(p["sessionKey"] as JsonValue, "sessionKey");
  const record = await ctx.sessionStore.loadSession(sessionKey);
  return (record ?? null) as unknown as JsonValue;
};

// ─── session.list ─────────────────────────────────────────────────────────────

export const sessionList: RpcHandler = async (_params, ctx) => {
  const records = await ctx.sessionStore.listSessions();
  return records as unknown as JsonValue;
};

// ─── session.cancel ───────────────────────────────────────────────────────────

export const sessionCancel: RpcHandler = async (params, ctx) => {
  const p = asRecord(params as JsonValue);
  const sessionKey = asString(p["sessionKey"] as JsonValue, "sessionKey");
  ctx.systemEventBus.enqueue("__cancel__", { sessionKey });
  return { ok: true };
};

// ─── exec.approve ─────────────────────────────────────────────────────────────

export const execApprove: RpcHandler = async (params, ctx) => {
  const p = asRecord(params as JsonValue);
  const approvalId = asString(p["approvalId"] as JsonValue, "approvalId");
  const decision =
    p["decision"] === "allow-always" ? "allow-always" : "allow-once";
  const resolved = ctx.approvalStore.resolve(approvalId, decision);
  return { ok: resolved };
};

// ─── exec.deny ────────────────────────────────────────────────────────────────

export const execDeny: RpcHandler = async (params, ctx) => {
  const p = asRecord(params as JsonValue);
  const approvalId = asString(p["approvalId"] as JsonValue, "approvalId");
  const resolved = ctx.approvalStore.resolve(approvalId, "deny");
  return { ok: resolved };
};

// ─── exec.list ────────────────────────────────────────────────────────────────

export const execList: RpcHandler = async (_params, ctx) => {
  return ctx.approvalStore.list() as unknown as JsonValue;
};

// ─── canvas.render ────────────────────────────────────────────────────────────

export const canvasRender: RpcHandler = async (params, ctx) => {
  const p = asRecord(params as JsonValue);
  const sessionKey = asString(p["sessionKey"] as JsonValue, "sessionKey");
  const layout = p["layout"] as unknown as import("@mini-openclaw/plugin-sdk").CanvasLayout;
  if (!layout || typeof layout !== "object") throw new Error("Missing layout");
  ctx.canvasManager.broadcast(sessionKey, layout);
  return { ok: true };
};

// ─── system.event ─────────────────────────────────────────────────────────────

export const systemEvent: RpcHandler = async (params, ctx) => {
  const p = asRecord(params as JsonValue);
  const sessionKey = asString(p["sessionKey"] as JsonValue, "sessionKey");
  const text = asString(p["text"] as JsonValue, "text");
  ctx.systemEventBus.enqueue(text, { sessionKey });
  return { ok: true };
};

// ─── Registry ─────────────────────────────────────────────────────────────────

export const rpcHandlers = new Map<string, RpcHandler>([
  ["session.create", sessionCreate],
  ["session.load", sessionLoad],
  ["session.list", sessionList],
  ["session.cancel", sessionCancel],
  ["exec.approve", execApprove],
  ["exec.deny", execDeny],
  ["exec.list", execList],
  ["canvas.render", canvasRender],
  ["system.event", systemEvent],
]);
