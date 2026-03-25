import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import type { SessionRecord, SessionStore, Message } from "@mini-openclaw/plugin-sdk";

function resolveBaseDir(): string {
  return process.env.MINI_OPENCLAW_BASE_DIR ?? path.join(os.homedir(), ".mini-openclaw");
}

export function resolveSessionsDir(): string {
  // Allow test override via env var (set before createSessionStore() is called)
  const dir = process.env.MINI_OPENCLAW_SESSIONS_DIR ?? path.join(resolveBaseDir(), "sessions");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function sessionDir(sessionKey: string): string {
  return path.join(resolveSessionsDir(), sessionKey);
}

function sessionMetaPath(sessionKey: string): string {
  return path.join(sessionDir(sessionKey), "meta.json");
}

function transcriptPath(sessionKey: string): string {
  return path.join(sessionDir(sessionKey), "transcript.jsonl");
}

function readMeta(sessionKey: string): SessionRecord | null {
  const p = sessionMetaPath(sessionKey);
  if (!fs.existsSync(p)) return null;
  try {
    return JSON.parse(fs.readFileSync(p, "utf8")) as SessionRecord;
  } catch {
    return null;
  }
}

function writeMeta(record: SessionRecord): void {
  const dir = sessionDir(record.sessionKey);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(sessionMetaPath(record.sessionKey), JSON.stringify(record, null, 2), "utf8");
}

export function createSessionStore(): SessionStore {
  return {
    async createSession(sessionKey: string, opts: Partial<SessionRecord> = {}) {
      const now = Date.now();
      const existing = readMeta(sessionKey);
      if (existing) return existing;

      const record: SessionRecord = {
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

    async loadSession(sessionKey: string) {
      return readMeta(sessionKey);
    },

    async updateSession(sessionKey: string, update: Partial<SessionRecord>) {
      const existing = readMeta(sessionKey);
      if (!existing) throw new Error(`Session not found: ${sessionKey}`);
      const updated = { ...existing, ...update };
      writeMeta(updated);
    },

    async listSessions() {
      const sessionsDir = resolveSessionsDir();
      const entries = fs.readdirSync(sessionsDir, { withFileTypes: true });
      const records: SessionRecord[] = [];
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        const meta = readMeta(entry.name);
        if (meta) records.push(meta);
      }
      return records.sort((a, b) => b.lastActiveAt - a.lastActiveAt);
    },

    async deleteSession(sessionKey: string) {
      const dir = sessionDir(sessionKey);
      if (fs.existsSync(dir)) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    },

    async appendTurn(sessionKey: string, message: Message) {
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

    async loadTranscript(sessionKey: string) {
      const tp = transcriptPath(sessionKey);
      if (!fs.existsSync(tp)) return [];
      const lines = fs.readFileSync(tp, "utf8").split("\n").filter(Boolean);
      const messages: Message[] = [];
      for (const line of lines) {
        try {
          messages.push(JSON.parse(line) as Message);
        } catch {
          // skip malformed lines
        }
      }
      return messages;
    },
  };
}
