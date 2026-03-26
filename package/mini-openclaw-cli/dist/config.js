import fs from "node:fs";
import path from "node:path";
import os from "node:os";
const CONFIG_PATH = path.join(os.homedir(), ".mini-openclaw", "config.json");
const DEFAULTS = {
    defaultModel: "claude-opus-4-5",
    defaultProvider: "anthropic",
    gateway: {
        port: 18800,
    },
    exec: {
        security: "allowlist",
        ask: "on-miss",
    },
};
export function loadConfig() {
    if (!fs.existsSync(CONFIG_PATH))
        return { ...DEFAULTS };
    try {
        const raw = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));
        return {
            ...DEFAULTS,
            ...raw,
            gateway: { ...DEFAULTS.gateway, ...(raw.gateway ?? {}) },
            exec: { ...DEFAULTS.exec, ...(raw.exec ?? {}) },
        };
    }
    catch {
        return { ...DEFAULTS };
    }
}
export function saveConfig(config) {
    fs.mkdirSync(path.dirname(CONFIG_PATH), { recursive: true });
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2), "utf8");
}
export function setConfigKey(key, value) {
    const config = loadConfig();
    const parts = key.split(".");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let obj = config;
    for (let i = 0; i < parts.length - 1; i++) {
        const part = parts[i];
        if (typeof obj[part] !== "object" || obj[part] === null) {
            obj[part] = {};
        }
        obj = obj[part];
    }
    const lastKey = parts[parts.length - 1];
    // Parse booleans and numbers
    if (value === "true")
        obj[lastKey] = true;
    else if (value === "false")
        obj[lastKey] = false;
    else if (/^\d+$/.test(value))
        obj[lastKey] = parseInt(value, 10);
    else
        obj[lastKey] = value;
    saveConfig(config);
}
//# sourceMappingURL=config.js.map