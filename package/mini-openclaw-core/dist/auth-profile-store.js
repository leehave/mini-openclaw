import fs from "node:fs";
import path from "node:path";
import os from "node:os";
const AUTH_PROFILES_PATH = path.join(os.homedir(), ".mini-openclaw", "auth-profiles.json");
function readAll() {
    if (!fs.existsSync(AUTH_PROFILES_PATH))
        return [];
    try {
        return JSON.parse(fs.readFileSync(AUTH_PROFILES_PATH, "utf8"));
    }
    catch {
        return [];
    }
}
function writeAll(profiles) {
    fs.mkdirSync(path.dirname(AUTH_PROFILES_PATH), { recursive: true });
    fs.writeFileSync(AUTH_PROFILES_PATH, JSON.stringify(profiles, null, 2), {
        encoding: "utf8",
        mode: 0o600,
    });
}
export function createAuthProfileStore() {
    // Per-provider round-robin cursor (in-memory only)
    const cursors = new Map();
    return {
        list() {
            return readAll();
        },
        get(id) {
            return readAll().find((p) => p.id === id) ?? null;
        },
        upsert(profile) {
            const all = readAll();
            const idx = all.findIndex((p) => p.id === profile.id);
            if (idx >= 0) {
                all[idx] = { ...all[idx], ...profile };
            }
            else {
                all.push(profile);
            }
            writeAll(all);
        },
        remove(id) {
            writeAll(readAll().filter((p) => p.id !== id));
        },
        selectProfile(provider) {
            const now = Date.now();
            const all = readAll().filter((p) => p.provider === provider &&
                (!p.cooldownUntil || p.cooldownUntil <= now) &&
                (!p.disabledUntil || p.disabledUntil <= now));
            if (all.length === 0)
                return null;
            const cursor = cursors.get(provider) ?? 0;
            const idx = cursor % all.length;
            cursors.set(provider, (cursor + 1) % all.length);
            return all[idx] ?? null;
        },
        markCooldown(id, durationMs) {
            const all = readAll();
            const profile = all.find((p) => p.id === id);
            if (!profile)
                return;
            profile.cooldownUntil = Date.now() + durationMs;
            profile.errorCount = (profile.errorCount ?? 0) + 1;
            writeAll(all);
        },
        markSuccess(id) {
            const all = readAll();
            const profile = all.find((p) => p.id === id);
            if (!profile)
                return;
            profile.cooldownUntil = undefined;
            profile.lastUsed = Date.now();
            profile.errorCount = 0;
            writeAll(all);
        },
    };
}
//# sourceMappingURL=auth-profile-store.js.map