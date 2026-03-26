// Core types shared across all mini-openclaw packages

export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

// ─── Tool ────────────────────────────────────────────────────────────────────

export type ToolCallId = string;

export type ToolParameters = Record<string, JsonValue>;

export type ToolResultContent =
  | { type: "text"; text: string }
  | { type: "image"; url: string; mimeType?: string };

export type AgentToolResult = {
  content: ToolResultContent[];
};

export type AgentToolExecuteFn = (
  toolCallId: ToolCallId,
  args: ToolParameters,
  signal?: AbortSignal,
  onUpdate?: (partial: AgentToolResult) => void,
) => Promise<AgentToolResult>;

export interface AgentTool {
  /** Unique name sent to the LLM */
  name: string;
  /** Human-readable label for UIs */
  label?: string;
  description: string;
  /** JSON Schema for parameters */
  parameters: Record<string, JsonValue>;
  execute: AgentToolExecuteFn;
}

// ─── Message / Turn ───────────────────────────────────────────────────────────

export type MessageRole = "user" | "assistant" | "tool" | "system";

export type MessageContent =
  | { type: "text"; text: string }
  | { type: "tool_use"; id: string; name: string; input: ToolParameters }
  | { type: "tool_result"; tool_use_id: string; content: ToolResultContent[] };

export interface Message {
  role: MessageRole;
  content: MessageContent | MessageContent[] | string;
  createdAt?: number;
}

// ─── Session ─────────────────────────────────────────────────────────────────

export interface SessionRecord {
  sessionKey: string;
  agentId?: string;
  createdAt: number;
  lastActiveAt: number;
  compactionCount: number;
  model?: string;
  systemPrompt?: string;
}

export interface SessionStore {
  createSession(sessionKey: string, opts?: Partial<SessionRecord>): Promise<SessionRecord>;
  loadSession(sessionKey: string): Promise<SessionRecord | null>;
  updateSession(sessionKey: string, update: Partial<SessionRecord>): Promise<void>;
  listSessions(): Promise<SessionRecord[]>;
  deleteSession(sessionKey: string): Promise<void>;
  appendTurn(sessionKey: string, message: Message): Promise<void>;
  loadTranscript(sessionKey: string): Promise<Message[]>;
}

// ─── Channel ─────────────────────────────────────────────────────────────────

export type InboundMessage = {
  text: string;
  from: string;
  sessionKey: string;
  threadId?: string;
  metadata?: Record<string, JsonValue>;
};

export type OutboundMessage = {
  text: string;
  sessionKey: string;
  threadId?: string;
  metadata?: Record<string, JsonValue>;
};

export type MessageHandler = (msg: InboundMessage) => Promise<void>;

export interface Channel {
  name: string;
  start(): Promise<void>;
  stop(): Promise<void>;
  onMessage(handler: MessageHandler): void;
  send(msg: OutboundMessage): Promise<void>;
}

// ─── Plugin / Extension ──────────────────────────────────────────────────────

export interface PluginContext {
  registerTool(tool: AgentTool): void;
  registerChannel(channel: Channel): void;
  getConfig<T = JsonValue>(key: string): T | undefined;
  sessionStore: SessionStore;
  gatewayRpc: GatewayRpcClient;
}

export type ToolFactory = (ctx: PluginContext) => AgentTool;
export type ChannelFactory = (ctx: PluginContext) => Channel;

export interface MiniPlugin {
  name: string;
  version: string;
  tools?: ToolFactory[];
  channels?: ChannelFactory[];
  onLoad?(ctx: PluginContext): Promise<void>;
  onUnload?(): Promise<void>;
}

// ─── Gateway RPC ─────────────────────────────────────────────────────────────

export type RpcMethod =
  | "session.create"
  | "session.load"
  | "session.prompt"
  | "session.cancel"
  | "session.list"
  | "agent.wait"
  | "exec.approve"
  | "exec.deny"
  | "exec.list"
  | "cron.list"
  | "cron.trigger"
  | "cron.add"
  | "cron.remove"
  | "canvas.render"
  | "canvas.event"
  | "plugin.list"
  | "system.event";

export type RpcRequest = {
  jsonrpc: "2.0";
  id: string | number;
  method: RpcMethod;
  params?: JsonValue;
};

export type RpcResponse<T = JsonValue> =
  | { jsonrpc: "2.0"; id: string | number; result: T }
  | { jsonrpc: "2.0"; id: string | number; error: { code: number; message: string; data?: JsonValue } };

export type RpcNotification = {
  jsonrpc: "2.0";
  method: string;
  params?: JsonValue;
};

export interface GatewayRpcClient {
  call<T = JsonValue>(method: RpcMethod, params?: JsonValue): Promise<T>;
  notify(method: string, params?: JsonValue): void;
  onNotification(method: string, handler: (params: JsonValue) => void): () => void;
  close(): void;
}

// ─── Auth Profile ─────────────────────────────────────────────────────────────

export type AuthCredentialKind = "api_key" | "token" | "oauth";

export interface AuthProfile {
  id: string;
  provider: string;
  kind: AuthCredentialKind;
  apiKey?: string;
  token?: string;
  cooldownUntil?: number;
  disabledUntil?: number;
  lastUsed?: number;
  errorCount?: number;
}

// ─── Exec / Process ──────────────────────────────────────────────────────────

export type ExecSecurity = "deny" | "allowlist" | "full";
export type ExecAsk = "off" | "on-miss" | "always";
export type ExecHost = "sandbox" | "gateway" | "node";

export type ExecApprovalDecision = "allow-once" | "allow-always" | "deny";

export interface ExecApprovalRequest {
  id: string;
  command: string;
  workdir: string;
  host: ExecHost;
  security: ExecSecurity;
  ask: ExecAsk;
  createdAtMs: number;
  expiresAtMs: number;
  sessionKey?: string;
  agentId?: string;
}

// ─── Canvas ───────────────────────────────────────────────────────────────────

export type CanvasWidgetKind =
  | "text"
  | "button"
  | "input"
  | "image"
  | "markdown"
  | "divider"
  | "group";

export interface CanvasWidget {
  id: string;
  kind: CanvasWidgetKind;
  label?: string;
  value?: string;
  children?: CanvasWidget[];
  meta?: Record<string, JsonValue>;
}

export interface CanvasLayout {
  widgets: CanvasWidget[];
  version: number;
}

export interface CanvasEvent {
  widgetId: string;
  eventType: "click" | "input" | "submit";
  value?: string;
  sessionKey: string;
}

// ─── Cron ────────────────────────────────────────────────────────────────────

export interface CronJob {
  id: string;
  schedule: string;
  prompt: string;
  sessionKey?: string;
  enabled: boolean;
  createdAt: number;
  lastRunAt?: number;
}

export interface CronJobRun {
  jobId: string;
  runId: string;
  startedAt: number;
  endedAt?: number;
  output?: string;
  exitStatus: "success" | "error" | "timeout";
  error?: string;
}

// ─── Skill ───────────────────────────────────────────────────────────────────

export interface SkillManifest {
  name: string;
  version: string;
  description: string;
  command: string;
  args?: string[];
  safeBin?: boolean;
  timeout?: number;
  env?: Record<string, string>;
}
