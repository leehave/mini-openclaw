import { Command } from "commander";
import crypto from "node:crypto";
import os from "node:os";
import path from "node:path";
import { loadConfig, setConfigKey } from "./config.js";
import { runInkRepl } from "./ink-repl.js";
import { createSessionStore, createAuthProfileStore, ProviderRegistry, AgentRunner, ToolRegistry, AnthropicProvider, OpenAIProvider, DeepSeekProvider, createExecTool, } from "@mini-openclaw/core";
import { createGatewayServer } from "@mini-openclaw/gateway";
import { McpClientManager, loadMcpServers } from "@mini-openclaw/mcp";
import { loadSkillsAsTools } from "@mini-openclaw/skill";
import { CronScheduler, addJob, readJobs, getJobHistory } from "@mini-openclaw/cron";
import { createCanvasServer, createCanvasTool } from "@mini-openclaw/canvas";
export function buildCli() {
    const program = new Command("mini-openclaw");
    program.version("0.1.0").description("Mini OpenClaw AI assistant");
    // ─── start ────────────────────────────────────────────────────────────────
    program
        .command("start")
        .description("Start the gateway and open the CLI REPL")
        .option("-s, --session <key>", "Session key to use")
        .option("-m, --model <model>", "Override default model")
        .action(async (opts) => {
        const config = loadConfig();
        const sessionStore = createSessionStore();
        const authProfileStore = createAuthProfileStore();
        const providerRegistry = new ProviderRegistry();
        const toolRegistry = new ToolRegistry();
        // Register providers based on auth profiles + env vars
        const profiles = authProfileStore.list();
        for (const profile of profiles) {
            if (profile.provider === "anthropic" && profile.apiKey) {
                providerRegistry.register(new AnthropicProvider(profile.apiKey));
            }
            if (profile.provider === "openai" && profile.apiKey) {
                providerRegistry.register(new OpenAIProvider(profile.apiKey));
            }
            if (profile.provider === "deepseek" && profile.apiKey) {
                providerRegistry.register(new DeepSeekProvider(profile.apiKey));
            }
        }
        // Register providers from env vars and create auth profiles if needed
        if (!providerRegistry.get("anthropic") && process.env.ANTHROPIC_API_KEY) {
            providerRegistry.register(new AnthropicProvider(process.env.ANTHROPIC_API_KEY));
            authProfileStore.upsert({
                id: `env-anthropic`,
                provider: "anthropic",
                kind: "api_key",
                apiKey: process.env.ANTHROPIC_API_KEY,
            });
        }
        if (!providerRegistry.get("openai") && process.env.OPENAI_API_KEY) {
            providerRegistry.register(new OpenAIProvider(process.env.OPENAI_API_KEY));
            authProfileStore.upsert({
                id: `env-openai`,
                provider: "openai",
                kind: "api_key",
                apiKey: process.env.OPENAI_API_KEY,
            });
        }
        if (!providerRegistry.get("deepseek") && process.env.DEEPSEEK_API_KEY) {
            providerRegistry.register(new DeepSeekProvider(process.env.DEEPSEEK_API_KEY));
            authProfileStore.upsert({
                id: `env-deepseek`,
                provider: "deepseek",
                kind: "api_key",
                apiKey: process.env.DEEPSEEK_API_KEY,
            });
        }
        // Register exec tool
        const execTool = createExecTool({
            security: config.exec.security,
            ask: config.exec.ask,
            onApprovalRequest: async (req) => {
                const readline = await import("node:readline");
                const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
                return new Promise((resolve) => {
                    rl.question(`\nAllow command? "${req.command}"\n  [y]es-once / [a]lways / [n]o: `, (answer) => {
                        rl.close();
                        if (answer === "a")
                            resolve("allow-always");
                        else if (answer === "y")
                            resolve("allow-once");
                        else
                            resolve("deny");
                    });
                });
            },
        });
        toolRegistry.register(execTool);
        // Load skills
        const skillTools = loadSkillsAsTools();
        for (const t of skillTools)
            toolRegistry.register(t);
        if (skillTools.length > 0) {
            console.log(`Loaded ${skillTools.length} skill(s)`);
        }
        // Start canvas server
        const canvasServer = createCanvasServer({ port: 18801 });
        try {
            await canvasServer.start();
            console.log(`Canvas server running at http://127.0.0.1:${canvasServer.port}`);
        }
        catch {
            console.warn("Canvas server failed to start (port may be in use)");
        }
        const canvasTool = createCanvasTool({ canvasServer });
        toolRegistry.register(canvasTool);
        // Load MCP servers
        if (config.mcp?.servers && Object.keys(config.mcp.servers).length > 0) {
            const mcpManager = new McpClientManager();
            const mcpTools = await loadMcpServers(mcpManager, config.mcp.servers);
            for (const t of mcpTools)
                toolRegistry.register(t);
        }
        // 优先级: 命令行参数 > 环境变量 > 配置文件
        const model = opts.model ?? process.env.DEFAULT_MODEL ?? config.defaultModel;
        const sessionKey = opts.session ?? `cli-${crypto.randomUUID().slice(0, 8)}`;
        const agentRunner = new AgentRunner({
            sessionStore,
            providerRegistry,
            authProfileStore,
            tools: toolRegistry.list(),
            defaultModel: model,
            defaultSystemPrompt: config.systemPrompt,
        });
        // Wire cron scheduler with isolated agent runner
        const cronScheduler = new CronScheduler();
        cronScheduler.setAgentRunner(async (prompt, cronSessionKey) => {
            try {
                const result = await agentRunner.run(cronSessionKey, prompt);
                return { output: result.text };
            }
            catch (err) {
                return { output: "", error: err instanceof Error ? err.message : String(err) };
            }
        });
        cronScheduler.loadAndSchedule();
        console.log(`Cron: ${readJobs().filter((j) => j.enabled).length} job(s) scheduled`);
        // Start gateway
        const gateway = createGatewayServer({ sessionStore, port: config.gateway.port });
        try {
            await gateway.start();
            console.log(`Gateway running on port ${gateway.port}`);
        }
        catch {
            console.warn("Gateway failed to start (may already be running)");
        }
        // Wire gateway webhook events to agent
        gateway.eventEmitter.on("webhook", async (payload) => {
            try {
                await agentRunner.run(payload.sessionKey, payload.text);
            }
            catch (err) {
                console.error("Webhook handler error:", err);
            }
        });
        await runInkRepl({ agentRunner, sessionKey });
        // Cleanup on exit
        cronScheduler.stop();
        await canvasServer.stop();
        await gateway.stop();
    });
    // ─── chat ─────────────────────────────────────────────────────────────────
    program
        .command("chat")
        .description("Open an interactive chat session")
        .option("-s, --session <key>", "Session key")
        .option("-m, --model <model>", "Model to use")
        .action(async (opts) => {
        // Same as start but without gateway
        const config = loadConfig();
        const sessionStore = createSessionStore();
        const authProfileStore = createAuthProfileStore();
        const providerRegistry = new ProviderRegistry();
        const toolRegistry = new ToolRegistry();
        if (process.env.ANTHROPIC_API_KEY) {
            providerRegistry.register(new AnthropicProvider(process.env.ANTHROPIC_API_KEY));
        }
        if (process.env.OPENAI_API_KEY) {
            providerRegistry.register(new OpenAIProvider(process.env.OPENAI_API_KEY));
        }
        if (process.env.DEEPSEEK_API_KEY) {
            providerRegistry.register(new DeepSeekProvider(process.env.DEEPSEEK_API_KEY));
        }
        const execTool = createExecTool({ security: config.exec.security, ask: config.exec.ask });
        toolRegistry.register(execTool);
        // 优先级: 命令行参数 > 环境变量 > 配置文件
        const model = opts.model ?? process.env.DEFAULT_MODEL ?? config.defaultModel;
        const sessionKey = opts.session ?? `cli-${crypto.randomUUID().slice(0, 8)}`;
        const agentRunner = new AgentRunner({
            sessionStore,
            providerRegistry,
            authProfileStore,
            tools: toolRegistry.list(),
            defaultModel: model,
        });
        await runInkRepl({ agentRunner, sessionKey });
    });
    // ─── session ──────────────────────────────────────────────────────────────
    const sessionCmd = program.command("session").description("Manage sessions");
    sessionCmd
        .command("list")
        .description("List all sessions")
        .action(async () => {
        const store = createSessionStore();
        const sessions = await store.listSessions();
        if (sessions.length === 0) {
            console.log("No sessions found.");
            return;
        }
        console.log(`${"Key".padEnd(40)} ${"Model".padEnd(20)} Last Active`);
        console.log("─".repeat(80));
        for (const s of sessions) {
            const lastActive = new Date(s.lastActiveAt).toLocaleString();
            console.log(`${s.sessionKey.padEnd(40)} ${(s.model ?? "default").padEnd(20)} ${lastActive}`);
        }
    });
    sessionCmd
        .command("show <key>")
        .description("Show session transcript")
        .action(async (key) => {
        const store = createSessionStore();
        const session = await store.loadSession(key);
        if (!session) {
            console.error(`Session not found: ${key}`);
            process.exit(1);
        }
        const transcript = await store.loadTranscript(key);
        console.log(`Session: ${key}`);
        console.log(`Model: ${session.model ?? "default"}`);
        console.log(`Turns: ${transcript.length}`);
        console.log("─".repeat(50));
        for (const msg of transcript) {
            const role = msg.role.toUpperCase().padEnd(10);
            const content = typeof msg.content === "string"
                ? msg.content.slice(0, 200)
                : JSON.stringify(msg.content).slice(0, 200);
            console.log(`[${role}] ${content}`);
        }
    });
    // ─── config ───────────────────────────────────────────────────────────────
    const configCmd = program.command("config").description("Manage configuration");
    configCmd
        .command("show")
        .description("Show current configuration")
        .action(() => {
        const config = loadConfig();
        console.log(JSON.stringify(config, null, 2));
    });
    configCmd
        .command("set <key> <value>")
        .description("Set a configuration key (dot-separated, e.g. exec.security)")
        .action((key, value) => {
        setConfigKey(key, value);
        console.log(`Set ${key} = ${value}`);
    });
    // ─── auth ─────────────────────────────────────────────────────────────────
    const authCmd = program.command("auth").description("Manage auth profiles");
    authCmd
        .command("add")
        .description("Add an API key")
        .option("-p, --provider <provider>", "Provider name (anthropic, openai, ...)", "anthropic")
        .option("-k, --key <apikey>", "API key")
        .action((opts) => {
        if (!opts.key) {
            console.error("--key is required");
            process.exit(1);
        }
        const store = createAuthProfileStore();
        const id = `${opts.provider}-${crypto.randomUUID().slice(0, 8)}`;
        store.upsert({
            id,
            provider: opts.provider,
            kind: "api_key",
            apiKey: opts.key,
        });
        console.log(`Added auth profile: ${id} (${opts.provider})`);
    });
    authCmd
        .command("list")
        .description("List auth profiles")
        .action(() => {
        const store = createAuthProfileStore();
        const profiles = store.list();
        if (profiles.length === 0) {
            console.log("No auth profiles found.");
            return;
        }
        for (const p of profiles) {
            const key = p.apiKey ? `${p.apiKey.slice(0, 6)}...` : "(no key)";
            const cooldown = p.cooldownUntil && p.cooldownUntil > Date.now()
                ? ` [cooldown until ${new Date(p.cooldownUntil).toLocaleTimeString()}]`
                : "";
            console.log(`${p.id} — ${p.provider} — ${key}${cooldown}`);
        }
    });
    authCmd
        .command("remove <id>")
        .description("Remove an auth profile")
        .action((id) => {
        const store = createAuthProfileStore();
        store.remove(id);
        console.log(`Removed: ${id}`);
    });
    // ─── gateway ──────────────────────────────────────────────────────────────
    const gatewayCmd = program.command("gateway").description("Gateway management");
    gatewayCmd
        .command("status")
        .description("Check gateway status")
        .action(async () => {
        const config = loadConfig();
        const port = config.gateway.port;
        try {
            const res = await fetch(`http://127.0.0.1:${port}/health`);
            const body = await res.json();
            console.log(`Gateway running on port ${port} (v${body.version})`);
        }
        catch {
            console.log(`Gateway not running on port ${port}`);
        }
    });
    // ─── plugin ───────────────────────────────────────────────────────────────
    const pluginCmd = program.command("plugin").description("Plugin management");
    pluginCmd
        .command("install <path>")
        .description("Install a plugin from a directory")
        .action(async (pluginPath) => {
        const fs = await import("node:fs");
        const extensionsPath = path.join(os.homedir(), ".mini-openclaw", "extensions.json");
        let extensions = [];
        if (fs.existsSync(extensionsPath)) {
            try {
                extensions = JSON.parse(fs.readFileSync(extensionsPath, "utf8"));
            }
            catch {
                extensions = [];
            }
        }
        const absPath = path.resolve(pluginPath);
        if (!extensions.some((e) => e.path === absPath)) {
            extensions.push({ path: absPath, enabled: true });
            fs.writeFileSync(extensionsPath, JSON.stringify(extensions, null, 2), "utf8");
            console.log(`Plugin installed: ${absPath}`);
        }
        else {
            console.log(`Plugin already installed: ${absPath}`);
        }
    });
    pluginCmd
        .command("list")
        .description("List installed plugins")
        .action(async () => {
        const fs = await import("node:fs");
        const extensionsPath = path.join(os.homedir(), ".mini-openclaw", "extensions.json");
        if (!fs.existsSync(extensionsPath)) {
            console.log("No plugins installed.");
            return;
        }
        try {
            const extensions = JSON.parse(fs.readFileSync(extensionsPath, "utf8"));
            for (const ext of extensions) {
                console.log(`${ext.enabled ? "[enabled]" : "[disabled]"} ${ext.path}`);
            }
        }
        catch {
            console.log("Error reading extensions.json");
        }
    });
    // ─── cron ─────────────────────────────────────────────────────────────────
    const cronCmd = program.command("cron").description("Cron job management");
    cronCmd
        .command("list")
        .description("List cron jobs")
        .action(() => {
        const jobs = readJobs();
        if (jobs.length === 0) {
            console.log("No cron jobs configured.");
            return;
        }
        for (const j of jobs) {
            const lastRun = j.lastRunAt ? new Date(j.lastRunAt).toLocaleString() : "never";
            const status = j.enabled ? "enabled" : "disabled";
            console.log(`${j.id.slice(0, 8)} [${status}] ${j.schedule.padEnd(20)} last: ${lastRun}`);
            console.log(`         ${j.prompt.slice(0, 80)}`);
        }
    });
    cronCmd
        .command("add")
        .description("Add a cron job")
        .requiredOption("--schedule <cron>", "Cron schedule (e.g. '0 9 * * *')")
        .requiredOption("--prompt <text>", "Prompt to run")
        .option("--session <key>", "Session key to use")
        .action((opts) => {
        const job = addJob({ schedule: opts.schedule, prompt: opts.prompt, sessionKey: opts.session });
        console.log(`Cron job added: ${job.id.slice(0, 8)} — "${opts.schedule}"`);
    });
    cronCmd
        .command("run <id>")
        .description("Manually trigger a cron job")
        .action(async (id) => {
        // Need agent runner — minimal one from config
        const config = loadConfig();
        const sessionStore = createSessionStore();
        const authProfileStore = createAuthProfileStore();
        const providerRegistry = new ProviderRegistry();
        if (process.env.ANTHROPIC_API_KEY) {
            providerRegistry.register(new AnthropicProvider(process.env.ANTHROPIC_API_KEY));
            authProfileStore.upsert({ id: `env-anthropic`, provider: "anthropic", kind: "api_key", apiKey: process.env.ANTHROPIC_API_KEY });
        }
        if (process.env.OPENAI_API_KEY) {
            providerRegistry.register(new OpenAIProvider(process.env.OPENAI_API_KEY));
            authProfileStore.upsert({ id: `env-openai`, provider: "openai", kind: "api_key", apiKey: process.env.OPENAI_API_KEY });
        }
        if (process.env.DEEPSEEK_API_KEY) {
            providerRegistry.register(new DeepSeekProvider(process.env.DEEPSEEK_API_KEY));
            authProfileStore.upsert({ id: `env-deepseek`, provider: "deepseek", kind: "api_key", apiKey: process.env.DEEPSEEK_API_KEY });
        }
        const agentRunner = new AgentRunner({
            sessionStore,
            providerRegistry,
            authProfileStore,
            tools: [],
            defaultModel: config.defaultModel,
        });
        const cronScheduler = new CronScheduler();
        cronScheduler.setAgentRunner(async (prompt, cronSessionKey) => {
            const result = await agentRunner.run(cronSessionKey, prompt);
            return { output: result.text };
        });
        const run = await cronScheduler.triggerJob(id);
        console.log(`Run ${run.runId.slice(0, 8)} — status: ${run.exitStatus}`);
        if (run.output)
            console.log(`Output: ${run.output.slice(0, 500)}`);
        if (run.error)
            console.error(`Error: ${run.error}`);
    });
    cronCmd
        .command("history <id>")
        .description("Show run history for a cron job")
        .action((id) => {
        const history = getJobHistory(id);
        if (history.length === 0) {
            console.log("No run history.");
            return;
        }
        for (const run of history) {
            const start = new Date(run.startedAt).toLocaleString();
            const dur = run.endedAt ? `${((run.endedAt - run.startedAt) / 1000).toFixed(1)}s` : "?";
            console.log(`${run.runId.slice(0, 8)} ${start} [${run.exitStatus}] ${dur}`);
        }
    });
    // ─── canvas ───────────────────────────────────────────────────────────────
    program
        .command("canvas open")
        .description("Open the canvas in the browser")
        .option("--port <port>", "Canvas server port", "18801")
        .option("-s, --session <key>", "Session key")
        .action(async (opts) => {
        const port = parseInt(opts.port, 10);
        const sessionKey = opts.session ?? "default";
        const open = await import("open");
        const url = `http://127.0.0.1:${port}/?session=${encodeURIComponent(sessionKey)}`;
        console.log(`Opening canvas: ${url}`);
        await open.default(url);
    });
    program
        .command("mcp list")
        .description("List configured MCP servers")
        .action(() => {
        const config = loadConfig();
        const servers = config.mcp?.servers ?? {};
        if (Object.keys(servers).length === 0) {
            console.log("No MCP servers configured. Add to ~/.mini-openclaw/config.json under mcp.servers");
            return;
        }
        for (const [name, srv] of Object.entries(servers)) {
            console.log(`${name}: ${srv.command} ${(srv.args ?? []).join(" ")}`);
        }
    });
    return program;
}
//# sourceMappingURL=commands.js.map