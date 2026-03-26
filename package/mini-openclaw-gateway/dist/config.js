import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const CONFIG_DIR = path.join(os.homedir(), ".mini-openclaw");
export function resolveConfigDir() {
    fs.mkdirSync(CONFIG_DIR, { recursive: true });
    return CONFIG_DIR;
}
export function resolveGatewayTokenPath() {
    return path.join(resolveConfigDir(), "gateway.token");
}
export function ensureGatewayToken() {
    const tokenPath = resolveGatewayTokenPath();
    if (fs.existsSync(tokenPath)) {
        return fs.readFileSync(tokenPath, "utf8").trim();
    }
    const token = crypto.randomBytes(32).toString("hex");
    fs.writeFileSync(tokenPath, token, { mode: 0o600 });
    return token;
}
export function loadGatewayToken() {
    const tokenPath = resolveGatewayTokenPath();
    if (!fs.existsSync(tokenPath))
        return null;
    return fs.readFileSync(tokenPath, "utf8").trim() || null;
}
export const DEFAULT_GATEWAY_PORT = 18800;
export function resolveGatewayPort() {
    const env = process.env.MINI_OPENCLAW_GATEWAY_PORT;
    if (env) {
        const parsed = parseInt(env, 10);
        if (Number.isFinite(parsed) && parsed > 0)
            return parsed;
    }
    return DEFAULT_GATEWAY_PORT;
}
//# sourceMappingURL=config.js.map