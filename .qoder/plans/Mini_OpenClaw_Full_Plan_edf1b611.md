# Mini OpenClaw Full Implementation Plan

## Repo Structure

```
mini-openclaw/
├── packages/
│   ├── core/              # Agent runtime, session, compaction, provider
│   ├── gateway/           # WebSocket/HTTP control plane
│   ├── cli/               # CLI entry, commands
│   ├── plugin-sdk/        # Public API for extensions
│   ├── mcp/               # MCP client integration
│   ├── skill/             # Skill loader + SafeBin
│   ├── cron/              # Cron scheduler + isolated runner
│   └── canvas/            # A2UI bundle host + WS
├── extensions/
│   └── example-ext/       # Sample extension (custom tool + channel)
├── pnpm-workspace.yaml
├── tsconfig.json
└── package.json
```

---

## Task 1: Project Scaffold

- Init pnpm monorepo with `pnpm-workspace.yaml`
- Root `tsconfig.json` with ESM + strict
- Shared `tsdown.config.ts` for building
- Root `package.json` scripts: `dev`, `build`, `test`
- Vitest config

---

## Task 2: `packages/core` — Agent Runtime

The heart of the system. Implements:

**Session Manager**
- `SessionStore`: JSONL transcript per session at `~/.mini-openclaw/sessions/<sessionKey>/transcript.jsonl`
- `createSession(sessionKey)`, `loadSession(sessionKey)`, `appendTurn()`
- Session lock (single writer, multiple readers)

**Compaction Engine**
- Mirrors OpenClaw's `src/agents/compaction.ts`
- Trigger: context window usage > 70%
- Summarize old turns via a separate "compaction agent" call
- Write compacted summary back as a synthetic turn

**Provider Layer**
- `ProviderRegistry`: register named providers (openai, anthropic, custom)
- `AuthProfileStore`: `~/.mini-openclaw/auth-profiles.json`, per-profile `cooldownUntil`
- `selectAuthProfile(provider)`: round-robin + cooldown skip
- `runAgentTurn(sessionKey, messages, tools)`: calls provider, returns streaming delta

**Subagent Registry**
- `SubagentRunRecord`: mirrors OpenClaw's type
- `registerSubagentRun()`, `completeSubagentRun()`, `markSubagentRunTerminated()`
- Dual completion: in-process event + Gateway RPC wait

**Tool Execution**
- `ExecTool`: simplified version of OpenClaw's `createExecTool`
- Security modes: `deny | allowlist | full`
- `ExecApprovalsStore`: `~/.mini-openclaw/exec-approvals.json`
- Process registry: `addSession()`, `appendOutput()`, `markExited()`

---

## Task 3: `packages/gateway` — Control Plane

Single persistent process, all other modules talk to it via RPC.

**HTTP + WebSocket Server**
- `express` or `fastify` HTTP server
- `ws` WebSocket server on same port
- Auth: bearer token from `~/.mini-openclaw/gateway.token`

**RPC Dispatcher**
- JSON-RPC 2.0 over WebSocket
- Methods:
  - `session.create`, `session.load`, `session.prompt`, `session.cancel`
  - `agent.wait` (long-poll for subagent completion)
  - `exec.approve`, `exec.deny`
  - `cron.list`, `cron.trigger`
  - `canvas.render`

**Session Store** (gateway-owned)
- In-memory map + disk flush
- `sessionKey → SessionRecord { agentId, createdAt, lastActiveAt, compactionCount }`

**System Events Queue**
- `enqueueSystemEvent(text, { sessionKey })`: wakes sleeping agent turns
- `requestHeartbeatNow()`: triggers pending agent wake-up

---

## Task 4: `packages/cli` — Entry Point

**Commands**

```
mini-openclaw start          # start gateway + CLI REPL
mini-openclaw chat           # interactive CLI channel (stdin/stdout)
mini-openclaw session list   # list sessions
mini-openclaw session show <key>
mini-openclaw cron list
mini-openclaw cron run <id>
mini-openclaw plugin install <path>
mini-openclaw canvas open
mini-openclaw mcp list
```

**CLI Channel** (REPL)
- `readline` or `@clack/prompts` for input
- Streams agent response deltas to stdout
- `/approve`, `/deny`, `/background` slash commands
- `OPENCLAW_SHELL=exec` env marker

**Config**
- `~/.mini-openclaw/config.json`: `{ defaultModel, gateway: { port, token }, ... }`
- `mini-openclaw config set key value`

---

## Task 5: `packages/plugin-sdk` — Extension API

Public types and helpers for extensions. Mirrors OpenClaw's plugin-sdk.

```typescript
// plugin-sdk/index.ts
export interface MiniPlugin {
  name: string;
  version: string;
  tools?: ToolFactory[];
  channels?: ChannelFactory[];
  onLoad?(ctx: PluginContext): Promise<void>;
  onUnload?(): Promise<void>;
}

export interface PluginContext {
  registerTool(tool: AgentTool): void;
  registerChannel(channel: Channel): void;
  getConfig<T>(key: string): T | undefined;
  sessionStore: SessionStore;
  gatewayRpc: GatewayRpcClient;
}

export interface Channel {
  name: string;
  start(): Promise<void>;
  stop(): Promise<void>;
  onMessage(handler: MessageHandler): void;
  send(to: string, message: OutboundMessage): Promise<void>;
}
```

**Extension Loader**
- `loadPlugin(dirPath)`: dynamic `import()` of `index.js`
- Validates `MiniPlugin` shape
- Calls `onLoad(ctx)` with injected context
- Registers tools into Agent Runtime's tool registry
- Registers channels into Channel Manager

**Extension Registry**
- `~/.mini-openclaw/extensions.json`: `[{ path, enabled }]`
- `mini-openclaw plugin install <path>` adds entry

---

## Task 6: `packages/mcp` — MCP Integration

```typescript
// mcp/client.ts
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

export class McpClientManager {
  private sessions = new Map<string, McpClientSession>();

  async connect(name: string, config: McpServerConfig): Promise<void>
  async listTools(name: string): Promise<McpTool[]>
  async callTool(name: string, toolName: string, args: unknown): Promise<McpToolResult>
  async disconnect(name: string): Promise<void>
}
```

**Config format** (mirrors OpenClaw acpx):
```json
{
  "mcpServers": {
    "canva": {
      "command": "npx",
      "args": ["-y", "mcp-remote@latest", "https://mcp.canva.com/mcp"],
      "env": { "CANVA_TOKEN": "..." }
    }
  }
}
```

**MCP Tool Bridge**
- `bridgeMcpToolsToAgent(manager, serverName)`: converts MCP tool list to `AgentTool[]`
- Each bridged tool calls `manager.callTool()` on invocation
- Reconnect on stdio transport disconnect (exponential backoff)

---

## Task 7: `packages/skill` — Skill System

**Skill Loader**
- Scan `~/.mini-openclaw/skills/` for `skill.json` manifests
- Each skill: `{ name, description, command, safeBin?, args? }`
- Register as `AgentTool` wrapping `ExecTool` with pre-filled command

**SafeBin Trust**
- Skill binary resolved path stored in `SkillBinTrustIndex`
- `isSafeBinUsage()`: path from trusted dir + profile validation
- Mirrors `src/infra/exec-safe-bin-policy.ts`

**Skill Pull** (optional)
- `mini-openclaw skill install <name>` fetches from ClawHub-compatible registry
- Validates manifest signature before install

---

## Task 8: `packages/cron` — Scheduler

**Job Registry**
- `~/.mini-openclaw/cron-jobs.json`: `[{ id, schedule, prompt, sessionKey, enabled }]`
- `mini-openclaw cron add --schedule "0 9 * * *" --prompt "..." --session <key>`

**Scheduler**
- `node-cron` or `cron` npm package for schedule parsing
- On fire: create isolated agent session, run prompt, store result in Job History

**Isolated Agent Runner**
- Mirrors `src/cron/isolated-agent/` in OpenClaw
- Each job run gets a fresh ephemeral session (no transcript carryover)
- Result: `{ jobId, runId, startedAt, endedAt, output, exitStatus }`
- History at `~/.mini-openclaw/cron-history/<jobId>/`

**Cron Channel**
- Implements `Channel` interface from plugin-sdk
- Fired by scheduler, routes to Agent Runtime
- Gateway RPC: `cron.list`, `cron.trigger`

---

## Task 9: `packages/canvas` — Canvas Runtime

**A2UI Bundle Host**
- Static file server for compiled A2UI bundle (`canvas/dist/`)
- `mini-openclaw canvas build` bundles widget code
- `mini-openclaw canvas open` launches browser to `http://localhost:<port>/canvas`

**Canvas WebSocket**
- Bidirectional WS on `/canvas/ws`
- Agent sends `canvas.render(layout)` RPC → pushed to browser
- Browser events (click, input) → pushed back to Agent as tool results

**Session-Aware Layout**
- Each session can have a canvas layout state
- `CanvasSession`: `{ sessionKey, layout, version }`
- Stored in `~/.mini-openclaw/canvas-sessions/`

---

## Task 10: Webhook Channel (built-in)

- HTTP POST `/webhook/:channelId` on Gateway
- Payload: `{ text, from?, metadata? }`
- Routes to session determined by `channelId → sessionKey` mapping
- Response: agent reply as JSON
- Auth: per-channel bearer token in config

---

## Task 11: Integration Wiring

Tie all packages together:

1. `packages/cli` imports `packages/gateway`, `packages/core`, `packages/cron`, `packages/canvas`
2. On `mini-openclaw start`:
   - Start Gateway HTTP+WS server
   - Load extensions from registry
   - Bridge MCP tools into Agent tool registry
   - Load skills into tool registry
   - Start cron scheduler
   - Start canvas bundle host
   - Open CLI REPL channel
3. Agent turn pipeline:
   ```
   UserInput
     → ChannelManager.dispatch()
     → Core.runAgentTurn()
       → ProviderRegistry.selectProfile()
       → Provider.streamCompletion()
       → ToolExecution (exec / mcp / skill / canvas)
       → Compaction check
     → ChannelManager.send(reply)
   ```

---

## Task 12: Testing

- Unit tests per package with Vitest
- Each package has `*.test-harness.ts` for mock setup
- Integration test: start gateway + send CLI prompt + assert output
- Cron integration: trigger job manually, assert history entry

---

## Implementation Order

1. Task 1 — Scaffold
2. Task 5 — Plugin SDK types (everything depends on these interfaces)
3. Task 3 — Gateway skeleton (RPC methods, session store)
4. Task 2 — Core agent runtime (session, provider, tool exec)
5. Task 4 — CLI commands + REPL channel
6. Task 6 — MCP integration
7. Task 7 — Skill system
8. Task 8 — Cron scheduler
9. Task 9 — Canvas runtime
10. Task 10 — Webhook channel
11. Task 11 — Wiring
12. Task 12 — Tests
