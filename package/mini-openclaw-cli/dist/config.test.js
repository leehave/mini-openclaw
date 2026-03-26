import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
// 在 mock 之前保存 tmpdir 引用
const tmpdir = process.env.TMPDIR || process.env.TMP || process.env.TEMP || "/tmp";
// Mock node:os 模块 - 使用默认导出
vi.mock("node:os", () => ({
    default: {
        homedir: vi.fn(),
        tmpdir: vi.fn(() => tmpdir),
    },
    homedir: vi.fn(),
    tmpdir: vi.fn(() => tmpdir),
}));
import os from "node:os";
describe("config", () => {
    const testDir = path.join(tmpdir, "mini-openclaw-test-" + Date.now());
    beforeEach(() => {
        // 创建测试目录
        if (!fs.existsSync(testDir)) {
            fs.mkdirSync(testDir, { recursive: true });
        }
        // 设置 mock 返回测试目录
        vi.mocked(os.homedir).mockReturnValue(testDir);
    });
    afterEach(() => {
        // 清理测试目录
        if (fs.existsSync(testDir)) {
            fs.rmSync(testDir, { recursive: true, force: true });
        }
        vi.clearAllMocks();
    });
    describe("loadConfig", () => {
        it("should return default config when file does not exist", async () => {
            const { loadConfig } = await import("./config.js");
            const config = loadConfig();
            expect(config).toHaveProperty("defaultModel");
            expect(config).toHaveProperty("defaultProvider");
            expect(config).toHaveProperty("gateway");
            expect(config).toHaveProperty("exec");
        });
        it("should load existing config file", async () => {
            const testConfig = {
                defaultModel: "test-model",
                defaultProvider: "openai",
            };
            // 创建 .mini-openclaw 目录和配置文件
            const miniOpenClawDir = path.join(testDir, ".mini-openclaw");
            fs.mkdirSync(miniOpenClawDir, { recursive: true });
            fs.writeFileSync(path.join(miniOpenClawDir, "config.json"), JSON.stringify(testConfig, null, 2));
            const { loadConfig } = await import("./config.js");
            const config = loadConfig();
            expect(config.defaultModel).toBe("test-model");
            expect(config.defaultProvider).toBe("openai");
        });
    });
    describe("saveConfig", () => {
        it("should save config to file", async () => {
            const miniOpenClawDir = path.join(testDir, ".mini-openclaw");
            const { saveConfig } = await import("./config.js");
            const testConfig = {
                defaultModel: "test-model",
                defaultProvider: "anthropic",
                gateway: { port: 18800 },
                exec: { security: "allowlist", ask: "on-miss" },
            };
            saveConfig(testConfig);
            const saved = JSON.parse(fs.readFileSync(path.join(miniOpenClawDir, "config.json"), "utf-8"));
            expect(saved.defaultModel).toBe("test-model");
            expect(saved.defaultProvider).toBe("anthropic");
        });
    });
    describe("setConfigKey", () => {
        it("should set a config key", async () => {
            const miniOpenClawDir = path.join(testDir, ".mini-openclaw");
            fs.mkdirSync(miniOpenClawDir, { recursive: true });
            // 先创建一个初始配置
            const initialConfig = {
                defaultModel: "original",
                defaultProvider: "anthropic",
                gateway: { port: 18800 },
                exec: { security: "allowlist", ask: "on-miss" },
            };
            fs.writeFileSync(path.join(miniOpenClawDir, "config.json"), JSON.stringify(initialConfig, null, 2));
            const { setConfigKey, loadConfig } = await import("./config.js");
            setConfigKey("defaultModel", "updated-model");
            const config = loadConfig();
            expect(config.defaultModel).toBe("updated-model");
            expect(config.defaultProvider).toBe("anthropic");
        });
        it("should parse boolean values", async () => {
            const miniOpenClawDir = path.join(testDir, ".mini-openclaw");
            fs.mkdirSync(miniOpenClawDir, { recursive: true });
            const initialConfig = {
                defaultModel: "test",
                defaultProvider: "anthropic",
                gateway: { port: 18800 },
                exec: { security: "allowlist", ask: "on-miss" },
            };
            fs.writeFileSync(path.join(miniOpenClawDir, "config.json"), JSON.stringify(initialConfig, null, 2));
            const { setConfigKey, loadConfig } = await import("./config.js");
            setConfigKey("exec.ask", "always");
            const config = loadConfig();
            expect(config.exec.ask).toBe("always");
        });
    });
});
//# sourceMappingURL=config.test.js.map