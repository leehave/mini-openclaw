import fs from "node:fs";
import path from "node:path";
import os from "node:os";
function resolveBaseDir() {
    return process.env.MINI_OPENCLAW_BASE_DIR ?? path.join(os.homedir(), ".mini-openclaw");
}
export function resolveSessionsDir() {
    // Allow test override via env var (set before createSessionStore() is called)
    const dir = process.env.MINI_OPENCLAW_SESSIONS_DIR ?? path.join(resolveBaseDir(), "sessions");
    fs.mkdirSync(dir, { recursive: true });
    return dir;
}
function sessionDir(sessionKey) {
    return path.join(resolveSessionsDir(), sessionKey);
}
function sessionMetaPath(sessionKey) {
    return path.join(sessionDir(sessionKey), "meta.json");
}
function transcriptPath(sessionKey) {
    return path.join(sessionDir(sessionKey), "transcript.jsonl");
}
function readMeta(sessionKey) {
    const p = sessionMetaPath(sessionKey);
    if (!fs.existsSync(p))
        return null;
    try {
        return JSON.parse(fs.readFileSync(p, "utf8"));
    }
    catch {
        return null;
    }
}
function writeMeta(record) {
    const dir = sessionDir(record.sessionKey);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(sessionMetaPath(record.sessionKey), JSON.stringify(record, null, 2), "utf8");
}
export function createSessionStore() {
    return {
        async createSession(sessionKey, opts = {}) {
            const now = Date.now();
            const existing = readMeta(sessionKey);
            if (existing)
                return existing;
            const record = {
                sessionKey,
                agentId: opts.agentId,
                createdAt: now,
                lastActiveAt: now,
                compactionCount: 0,
                model: opts.model,
                systemPrompt: opts.systemPrompt,
            };
            writeMeta(record);
            return record;
        },
        async loadSession(sessionKey) {
            return readMeta(sessionKey);
        },
        async updateSession(sessionKey, update) {
            const existing = readMeta(sessionKey);
            if (!existing)
                throw new Error(`Session not found: ${sessionKey}`);
            const updated = { ...existing, ...update };
            writeMeta(updated);
        },
        async listSessions() {
            const sessionsDir = resolveSessionsDir();
            const entries = fs.readdirSync(sessionsDir, { withFileTypes: true });
            const records = [];
            for (const entry of entries) {
                if (!entry.isDirectory())
                    continue;
                const meta = readMeta(entry.name);
                if (meta)
                    records.push(meta);
            }
            return records.sort((a, b) => b.lastActiveAt - a.lastActiveAt);
        },
        async deleteSession(sessionKey) {
            const dir = sessionDir(sessionKey);
            if (fs.existsSync(dir)) {
                fs.rmSync(dir, { recursive: true, force: true });
            }
        },
        async appendTurn(sessionKey, message) {
            const dir = sessionDir(sessionKey);
            fs.mkdirSync(dir, { recursive: true });
            const line = JSON.stringify(message) + "\n";
            fs.appendFileSync(transcriptPath(sessionKey), line, "utf8");
            // Also update lastActiveAt
            const meta = readMeta(sessionKey);
            if (meta) {
                meta.lastActiveAt = Date.now();
                writeMeta(meta);
            }
        },
        async loadTranscript(sessionKey) {
            const tp = transcriptPath(sessionKey);
            if (!fs.existsSync(tp))
                return [];
            const lines = fs.readFileSync(tp, "utf8").split("\n").filter(Boolean);
            const messages = [];
            for (const line of lines) {
                try {
                    messages.push(JSON.parse(line));
                }
                catch {
                    // skip malformed lines
                }
            }
            return messages;
        },
    };
}
//# sourceMappingURL=session-store.js.map