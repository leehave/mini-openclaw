// Typed helper to safely read string params
function asString(v, field) {
    if (typeof v !== "string")
        throw new Error(`Expected string for ${field}`);
    return v;
}
function asRecord(v) {
    if (typeof v !== "object" || v === null || Array.isArray(v))
        throw new Error("Expected object params");
    return v;
}
// ─── session.create ──────────────────────────────────────────────────────────
export const sessionCreate = async (params, ctx) => {
    const p = asRecord(params);
    const sessionKey = asString(p["sessionKey"], "sessionKey");
    const record = await ctx.sessionStore.createSession(sessionKey, {
        model: typeof p["model"] === "string" ? p["model"] : undefined,
        systemPrompt: typeof p["systemPrompt"] === "string" ? p["systemPrompt"] : undefined,
    });
    return record;
};
// ─── session.load ─────────────────────────────────────────────────────────────
export const sessionLoad = async (params, ctx) => {
    const p = asRecord(params);
    const sessionKey = asString(p["sessionKey"], "sessionKey");
    const record = await ctx.sessionStore.loadSession(sessionKey);
    return (record ?? null);
};
// ─── session.list ─────────────────────────────────────────────────────────────
export const sessionList = async (_params, ctx) => {
    const records = await ctx.sessionStore.listSessions();
    return records;
};
// ─── session.cancel ───────────────────────────────────────────────────────────
export const sessionCancel = async (params, ctx) => {
    const p = asRecord(params);
    const sessionKey = asString(p["sessionKey"], "sessionKey");
    ctx.systemEventBus.enqueue("__cancel__", { sessionKey });
    return { ok: true };
};
// ─── exec.approve ─────────────────────────────────────────────────────────────
export const execApprove = async (params, ctx) => {
    const p = asRecord(params);
    const approvalId = asString(p["approvalId"], "approvalId");
    const decision = p["decision"] === "allow-always" ? "allow-always" : "allow-once";
    const resolved = ctx.approvalStore.resolve(approvalId, decision);
    return { ok: resolved };
};
// ─── exec.deny ────────────────────────────────────────────────────────────────
export const execDeny = async (params, ctx) => {
    const p = asRecord(params);
    const approvalId = asString(p["approvalId"], "approvalId");
    const resolved = ctx.approvalStore.resolve(approvalId, "deny");
    return { ok: resolved };
};
// ─── exec.list ────────────────────────────────────────────────────────────────
export const execList = async (_params, ctx) => {
    return ctx.approvalStore.list();
};
// ─── canvas.render ────────────────────────────────────────────────────────────
export const canvasRender = async (params, ctx) => {
    const p = asRecord(params);
    const sessionKey = asString(p["sessionKey"], "sessionKey");
    const layout = p["layout"];
    if (!layout || typeof layout !== "object")
        throw new Error("Missing layout");
    ctx.canvasManager.broadcast(sessionKey, layout);
    return { ok: true };
};
// ─── system.event ─────────────────────────────────────────────────────────────
export const systemEvent = async (params, ctx) => {
    const p = asRecord(params);
    const sessionKey = asString(p["sessionKey"], "sessionKey");
    const text = asString(p["text"], "text");
    ctx.systemEventBus.enqueue(text, { sessionKey });
    return { ok: true };
};
// ─── Registry ─────────────────────────────────────────────────────────────────
export const rpcHandlers = new Map([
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
//# sourceMappingURL=rpc-handlers.js.map