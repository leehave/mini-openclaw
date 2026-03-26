import { describe, it, expect, beforeEach, afterEach } from "vitest";
import os from "node:os";
import fs from "node:fs";
import path from "node:path";
import { createSessionStore } from "./session-store.js";
// Use a temp dir for each test run to avoid cross-test pollution
let testDir;
let store;
beforeEach(() => {
    testDir = fs.mkdtempSync(path.join(os.tmpdir(), "mini-openclaw-test-"));
    // Override the sessions dir by env var
    process.env.MINI_OPENCLAW_SESSIONS_DIR = testDir;
    store = createSessionStore();
});
afterEach(() => {
    delete process.env.MINI_OPENCLAW_SESSIONS_DIR;
    fs.rmSync(testDir, { recursive: true, force: true });
});
describe("SessionStore", () => {
    it("createSession returns a new record", async () => {
        const record = await store.createSession("test-1");
        expect(record.sessionKey).toBe("test-1");
        expect(record.compactionCount).toBe(0);
        expect(typeof record.createdAt).toBe("number");
    });
    it("createSession is idempotent — returns existing on second call", async () => {
        const first = await store.createSession("test-2");
        const second = await store.createSession("test-2");
        expect(second.createdAt).toBe(first.createdAt);
    });
    it("loadSession returns null for unknown key", async () => {
        const result = await store.loadSession("nonexistent");
        expect(result).toBeNull();
    });
    it("loadSession returns record after creation", async () => {
        await store.createSession("test-3", { model: "claude-opus-4-5" });
        const record = await store.loadSession("test-3");
        expect(record?.model).toBe("claude-opus-4-5");
    });
    it("updateSession updates fields", async () => {
        await store.createSession("test-4");
        await store.updateSession("test-4", { model: "gpt-4o", compactionCount: 1 });
        const record = await store.loadSession("test-4");
        expect(record?.model).toBe("gpt-4o");
        expect(record?.compactionCount).toBe(1);
    });
    it("appendTurn stores messages", async () => {
        await store.createSession("test-5");
        await store.appendTurn("test-5", { role: "user", content: "hello" });
        await store.appendTurn("test-5", { role: "assistant", content: "hi" });
        const transcript = await store.loadTranscript("test-5");
        expect(transcript).toHaveLength(2);
        expect(transcript[0]?.role).toBe("user");
        expect(transcript[1]?.role).toBe("assistant");
    });
    it("listSessions returns all sessions sorted by lastActiveAt desc", async () => {
        await store.createSession("s-alpha");
        await new Promise((r) => setTimeout(r, 5));
        await store.createSession("s-beta");
        const sessions = await store.listSessions();
        expect(sessions.length).toBeGreaterThanOrEqual(2);
        expect(sessions[0]?.sessionKey).toBe("s-beta");
    });
    it("deleteSession removes the session", async () => {
        await store.createSession("test-del");
        await store.deleteSession("test-del");
        const record = await store.loadSession("test-del");
        expect(record).toBeNull();
    });
});
//# sourceMappingURL=session-store.test.js.map