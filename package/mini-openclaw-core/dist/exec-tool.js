import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
const APPROVALS_PATH = path.join(os.homedir(), ".mini-openclaw", "exec-approvals.json");
function readApprovals() {
    if (!fs.existsSync(APPROVALS_PATH))
        return { allowlist: [] };
    try {
        return JSON.parse(fs.readFileSync(APPROVALS_PATH, "utf8"));
    }
    catch {
        return { allowlist: [] };
    }
}
function writeApprovals(data) {
    fs.mkdirSync(path.dirname(APPROVALS_PATH), { recursive: true });
    fs.writeFileSync(APPROVALS_PATH, JSON.stringify(data, null, 2), { mode: 0o600 });
}
function isAllowlisted(command) {
    const data = readApprovals();
    return data.allowlist.some((entry) => {
        // Simple glob-like matching: exact or prefix wildcard
        if (entry.pattern.endsWith("*")) {
            return command.startsWith(entry.pattern.slice(0, -1));
        }
        return command === entry.pattern || command.startsWith(entry.pattern + " ");
    });
}
export function addAllowlistEntry(pattern, sessionKey) {
    const data = readApprovals();
    if (!data.allowlist.some((e) => e.pattern === pattern)) {
        data.allowlist.push({ pattern, addedAt: Date.now(), sessionKey });
        writeApprovals(data);
    }
}
const processRegistry = new Map();
export function getProcessSession(id) {
    return processRegistry.get(id) ?? null;
}
export function listProcessSessions() {
    return Array.from(processRegistry.values());
}
export function createExecTool(opts = {}) {
    const { security = "allowlist", ask = "on-miss", sessionKey, workdir = process.cwd(), onApprovalRequest, } = opts;
    return {
        name: "exec",
        label: "Shell",
        description: "Execute a shell command. Returns stdout and stderr. For long-running commands, use background=true.",
        parameters: {
            type: "object",
            properties: {
                command: { type: "string", description: "Shell command to execute" },
                workdir: { type: "string", description: "Working directory (optional)" },
                timeout: { type: "number", description: "Timeout in milliseconds (default: 30000)" },
                background: { type: "boolean", description: "Run in background (default: false)" },
            },
            required: ["command"],
        },
        async execute(toolCallId, args) {
            const command = args["command"];
            const cmdWorkdir = args["workdir"] ?? workdir;
            const timeout = args["timeout"] ?? 30_000;
            const background = args["background"] ?? false;
            if (!command || typeof command !== "string") {
                return { content: [{ type: "text", text: "Error: command is required" }] };
            }
            // ── Security Gate ──────────────────────────────────────────────────────
            if (security === "deny") {
                return {
                    content: [{ type: "text", text: "Error: exec is disabled (security=deny)" }],
                };
            }
            const needsApproval = () => {
                if (ask === "always")
                    return true;
                if (security === "full")
                    return false;
                // security === "allowlist": approve if not in allowlist
                return !isAllowlisted(command);
            };
            if (needsApproval() && ask !== "off") {
                const approvalRequest = {
                    id: crypto.randomUUID(),
                    command,
                    workdir: cmdWorkdir,
                    host: "node",
                    security,
                    ask,
                    createdAtMs: Date.now(),
                    expiresAtMs: Date.now() + 120_000,
                    sessionKey,
                };
                const decision = onApprovalRequest
                    ? await onApprovalRequest(approvalRequest)
                    : "deny";
                if (decision === "deny") {
                    return { content: [{ type: "text", text: `Command denied: ${command}` }] };
                }
                if (decision === "allow-always") {
                    // Persist first token as allowlist pattern
                    const firstToken = command.split(" ")[0] ?? command;
                    addAllowlistEntry(firstToken, sessionKey);
                }
            }
            // ── Execution ─────────────────────────────────────────────────────────
            const processId = toolCallId;
            const session = {
                id: processId,
                command,
                startedAt: Date.now(),
                stdout: "",
                stderr: "",
                status: "running",
            };
            processRegistry.set(processId, session);
            return new Promise((resolve) => {
                const proc = spawn("sh", ["-c", command], {
                    cwd: cmdWorkdir,
                    env: { ...process.env },
                    stdio: "pipe",
                });
                session.pid = proc.pid;
                let stdoutBuffer = "";
                let stderrBuffer = "";
                proc.stdout.on("data", (chunk) => {
                    const text = chunk.toString();
                    stdoutBuffer += text;
                    session.stdout += text;
                });
                proc.stderr.on("data", (chunk) => {
                    const text = chunk.toString();
                    stderrBuffer += text;
                    session.stderr += text;
                });
                const timeoutId = background
                    ? null
                    : setTimeout(() => {
                        proc.kill("SIGTERM");
                        session.status = "killed";
                        resolve({
                            content: [
                                {
                                    type: "text",
                                    text: `Command timed out after ${timeout}ms\nstdout:\n${stdoutBuffer}\nstderr:\n${stderrBuffer}`,
                                },
                            ],
                        });
                    }, timeout);
                proc.on("close", (code) => {
                    if (timeoutId)
                        clearTimeout(timeoutId);
                    session.exitedAt = Date.now();
                    session.exitCode = code ?? -1;
                    session.status = "exited";
                    if (background) {
                        resolve({
                            content: [
                                {
                                    type: "text",
                                    text: `Process started in background (pid: ${proc.pid}). Use processId="${processId}" to check status.`,
                                },
                            ],
                        });
                        return;
                    }
                    const output = [
                        stdoutBuffer && `stdout:\n${stdoutBuffer}`,
                        stderrBuffer && `stderr:\n${stderrBuffer}`,
                        `exit code: ${code ?? -1}`,
                    ]
                        .filter(Boolean)
                        .join("\n");
                    resolve({ content: [{ type: "text", text: output || "(no output)" }] });
                });
                proc.on("error", (err) => {
                    if (timeoutId)
                        clearTimeout(timeoutId);
                    session.status = "exited";
                    session.exitCode = -1;
                    resolve({
                        content: [{ type: "text", text: `Error spawning process: ${err.message}` }],
                    });
                });
                if (background) {
                    // Resolve immediately after spawning
                    setTimeout(() => {
                        resolve({
                            content: [
                                {
                                    type: "text",
                                    text: `Process started in background (pid: ${proc.pid}). Use processId="${processId}" to check status.`,
                                },
                            ],
                        });
                    }, 100);
                }
            });
        },
    };
}
//# sourceMappingURL=exec-tool.js.map