import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import type {
  AgentTool,
  AgentToolResult,
  ExecSecurity,
  ExecAsk,
  ExecApprovalRequest,
  ToolParameters,
} from "@mini-openclaw/plugin-sdk";

// ─── Exec Approvals Store (disk-backed) ──────────────────────────────────────

type AllowlistEntry = {
  pattern: string;
  addedAt: number;
  sessionKey?: string;
};

const APPROVALS_PATH = path.join(os.homedir(), ".mini-openclaw", "exec-approvals.json");

type ApprovalsFile = {
  allowlist: AllowlistEntry[];
};

function readApprovals(): ApprovalsFile {
  if (!fs.existsSync(APPROVALS_PATH)) return { allowlist: [] };
  try {
    return JSON.parse(fs.readFileSync(APPROVALS_PATH, "utf8")) as ApprovalsFile;
  } catch {
    return { allowlist: [] };
  }
}

function writeApprovals(data: ApprovalsFile): void {
  fs.mkdirSync(path.dirname(APPROVALS_PATH), { recursive: true });
  fs.writeFileSync(APPROVALS_PATH, JSON.stringify(data, null, 2), { mode: 0o600 });
}

function isAllowlisted(command: string): boolean {
  const data = readApprovals();
  return data.allowlist.some((entry) => {
    // Simple glob-like matching: exact or prefix wildcard
    if (entry.pattern.endsWith("*")) {
      return command.startsWith(entry.pattern.slice(0, -1));
    }
    return command === entry.pattern || command.startsWith(entry.pattern + " ");
  });
}

export function addAllowlistEntry(pattern: string, sessionKey?: string): void {
  const data = readApprovals();
  if (!data.allowlist.some((e) => e.pattern === pattern)) {
    data.allowlist.push({ pattern, addedAt: Date.now(), sessionKey });
    writeApprovals(data);
  }
}

// ─── Process Registry ─────────────────────────────────────────────────────────

export type ProcessSession = {
  id: string;
  command: string;
  pid?: number;
  startedAt: number;
  exitedAt?: number;
  exitCode?: number;
  stdout: string;
  stderr: string;
  status: "running" | "exited" | "killed";
};

const processRegistry = new Map<string, ProcessSession>();

export function getProcessSession(id: string): ProcessSession | null {
  return processRegistry.get(id) ?? null;
}

export function listProcessSessions(): ProcessSession[] {
  return Array.from(processRegistry.values());
}

// ─── Exec Tool Factory ────────────────────────────────────────────────────────

export type ExecToolOptions = {
  security?: ExecSecurity;
  ask?: ExecAsk;
  sessionKey?: string;
  workdir?: string;
  /**
   * Called when the tool needs approval. Returns the decision.
   * If not provided, defaults to "deny" when ask is not "off".
   */
  onApprovalRequest?: (req: ExecApprovalRequest) => Promise<"allow-once" | "allow-always" | "deny">;
};

export function createExecTool(opts: ExecToolOptions = {}): AgentTool {
  const {
    security = "allowlist",
    ask = "on-miss",
    sessionKey,
    workdir = process.cwd(),
    onApprovalRequest,
  } = opts;

  return {
    name: "exec",
    label: "Shell",
    description:
      "Execute a shell command. Returns stdout and stderr. For long-running commands, use background=true.",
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

    async execute(toolCallId: string, args: ToolParameters): Promise<AgentToolResult> {
      const command = args["command"] as string;
      const cmdWorkdir = (args["workdir"] as string | undefined) ?? workdir;
      const timeout = (args["timeout"] as number | undefined) ?? 30_000;
      const background = (args["background"] as boolean | undefined) ?? false;

      if (!command || typeof command !== "string") {
        return { content: [{ type: "text", text: "Error: command is required" }] };
      }

      // ── Security Gate ──────────────────────────────────────────────────────

      if (security === "deny") {
        return {
          content: [{ type: "text", text: "Error: exec is disabled (security=deny)" }],
        };
      }

      const needsApproval = (): boolean => {
        if (ask === "always") return true;
        if (security === "full") return false;
        // security === "allowlist": approve if not in allowlist
        return !isAllowlisted(command);
      };

      if (needsApproval() && ask !== "off") {
        const approvalRequest: ExecApprovalRequest = {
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
      const session: ProcessSession = {
        id: processId,
        command,
        startedAt: Date.now(),
        stdout: "",
        stderr: "",
        status: "running",
      };
      processRegistry.set(processId, session);

      return new Promise<AgentToolResult>((resolve) => {
        const proc = spawn("sh", ["-c", command], {
          cwd: cmdWorkdir,
          env: { ...process.env },
          stdio: "pipe",
        });

        session.pid = proc.pid;

        let stdoutBuffer = "";
        let stderrBuffer = "";

        proc.stdout.on("data", (chunk: Buffer) => {
          const text = chunk.toString();
          stdoutBuffer += text;
          session.stdout += text;
        });

        proc.stderr.on("data", (chunk: Buffer) => {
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
          if (timeoutId) clearTimeout(timeoutId);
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
          if (timeoutId) clearTimeout(timeoutId);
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
