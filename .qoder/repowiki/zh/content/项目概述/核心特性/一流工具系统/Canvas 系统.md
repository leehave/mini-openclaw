# Canvas 系统

<cite>
**本文引用的文件**
- [SKILL.md](file://skills/canvas/SKILL.md)
- [a2ui.ts](file://src/canvas-host/a2ui.ts)
- [server.ts](file://src/canvas-host/server.ts)
- [file-resolver.ts](file://src/canvas-host/file-resolver.ts)
- [canvas-tool.ts](file://src/agents/tools/canvas-tool.ts)
- [canvas-capability.ts](file://src/gateway/canvas-capability.ts)
- [nodes-canvas.ts](file://src/cli/nodes-canvas.ts)
- [register.canvas.ts](file://src/cli/nodes-cli/register.canvas.ts)
- [CanvasCommands.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasCommands.swift)
- [CanvasWindow.swift](file://apps/macos/Sources/OpenClaw/CanvasWindow.swift)
- [CanvasSchemeHandler.swift](file://apps/macos/Sources/OpenClaw/CanvasSchemeHandler.swift)
- [CanvasScheme.swift](file://apps/macos/Sources/OpenClaw/CanvasScheme.swift)
- [CanvasA2UIActionMessageHandler.swift](file://apps/macos/Sources/OpenClaw/CanvasA2UIActionMessageHandler.swift)
- [CanvasController.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CanvasController.kt)
- [OpenClawCanvasA2UIAction.kt](file://apps/android/app/src/main/java/ai/openclaw/app/protocol/OpenClawCanvasA2UIAction.kt)
- [CanvasScreen.kt](file://apps/android/app/src/main/java/ai/openclaw/app/ui/CanvasScreen.kt)
- [CanvasA2UIAction.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIAction.swift)
- [CanvasA2UICommands.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UICommands.swift)
- [canvas-a2ui-copy.ts](file://scripts/canvas-a2ui-copy.ts)
- [canvas-host-url.ts](file://src/infra/canvas-host-url.ts)
</cite>

## 目录
1. [简介](#简介)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖关系分析](#依赖关系分析)
7. [性能考虑](#性能考虑)
8. [故障排查指南](#故障排查指南)
9. [结论](#结论)
10. [附录](#附录)

## 简介
本文件系统性阐述 OpenClaw 的 Canvas 系统，涵盖 A2UI（Agent-to-User Interface）主机、实时可视化工作区、Canvas 操作接口、屏幕共享与图像处理等能力。重点说明 Canvas 的实现原理：基于 HTTP 的静态资源服务、WebSocket 实时热重载、URL 能力令牌与作用域路径、跨平台节点桥接与事件处理机制。同时给出在 AI 代理交互中的应用价值：可视化输出、动态 UI 生成、实时反馈与协作。

## 项目结构
Canvas 系统由“主机层”“网关层”“节点层”三部分组成：
- 主机层：Canvas Host 提供 HTTP 服务与 WebSocket 广播，支持本地开发热重载与 A2UI 资产托管。
- 网关层：Canvas 能力令牌与作用域 URL 规范，确保安全访问 Canvas Host。
- 节点层：iOS/Android/macOS 节点通过 WebView 渲染 Canvas 内容，并与主机进行双向通信。

```mermaid
graph TB
subgraph "主机层"
CH["Canvas Host(HTTP)<br/>WebSocket 广播"]
A2UI["A2UI 资产托管<br/>注入 WebSocket 客户端"]
end
subgraph "网关层"
CAP["Canvas 能力令牌<br/>作用域 URL 重写"]
end
subgraph "节点层"
IOS["iOS WebView"]
AND["Android WebView"]
MAC["macOS WebView"]
end
CH --> CAP
CAP --> IOS
CAP --> AND
CAP --> MAC
CH -. "热重载广播" .-> IOS
CH -. "热重载广播" .-> AND
CH -. "热重载广播" .-> MAC
A2UI --> IOS
A2UI --> AND
A2UI --> MAC
```

**图表来源**
- [server.ts](file://src/canvas-host/server.ts#L399-L479)
- [a2ui.ts](file://src/canvas-host/a2ui.ts#L142-L210)
- [canvas-capability.ts](file://src/gateway/canvas-capability.ts#L42-L87)

**章节来源**
- [server.ts](file://src/canvas-host/server.ts#L1-L479)
- [a2ui.ts](file://src/canvas-host/a2ui.ts#L1-L210)
- [canvas-capability.ts](file://src/gateway/canvas-capability.ts#L1-L88)

## 核心组件
- Canvas Host HTTP 服务器：提供静态资源服务、WebSocket 升级、热重载广播、A2UI 资产托管。
- 文件解析器：安全地将 URL 映射到根目录内的文件，防止路径穿越。
- Canvas 工具（Agent）：面向 AI 代理的统一操作入口，支持 present/hide/navigate/eval/snapshot/a2ui_push/a2ui_reset。
- CLI 命令：提供节点侧的 canvas 子命令与 A2UI 推送/重置能力。
- 能力令牌与作用域 URL：为 Canvas Host 提供临时访问令牌与路径重写规则。
- 跨平台节点实现：iOS/Android/macOS WebView 渲染与 A2UI 消息桥接。

**章节来源**
- [server.ts](file://src/canvas-host/server.ts#L205-L397)
- [file-resolver.ts](file://src/canvas-host/file-resolver.ts#L11-L51)
- [canvas-tool.ts](file://src/agents/tools/canvas-tool.ts#L80-L216)
- [register.canvas.ts](file://src/cli/nodes-cli/register.canvas.ts#L28-L246)
- [canvas-capability.ts](file://src/gateway/canvas-capability.ts#L20-L87)

## 架构总览
Canvas 系统采用“主机-网关-节点”的分层架构：
- Canvas Host 作为静态资源与 WebSocket 服务端，负责热重载与 A2UI 注入。
- 网关层通过能力令牌与作用域 URL，将原始 URL 重写为带 oc_cap 的受限路径，确保访问安全。
- 节点侧通过 WebView 加载 Canvas URL，接收热重载指令并执行 A2UI 动态渲染。

```mermaid
sequenceDiagram
participant Agent as "AI 代理"
participant Tool as "Canvas 工具"
participant Gateway as "网关 RPC"
participant Node as "节点 WebView"
participant Host as "Canvas Host(HTTP)"
participant WS as "WebSocket 服务器"
Agent->>Tool : 调用 canvas.present/navigate/eval/snapshot
Tool->>Gateway : node.invoke(command, params)
Gateway->>Node : IPC/远程调用
Node->>Host : GET /__openclaw__/canvas/... (含 oc_cap)
Host-->>Node : 返回 HTML(注入 WebSocket 客户端)
WS-->>Node : reload 指令(文件变更)
Node-->>Agent : 执行结果/截图数据
```

**图表来源**
- [canvas-tool.ts](file://src/agents/tools/canvas-tool.ts#L88-L213)
- [register.canvas.ts](file://src/cli/nodes-cli/register.canvas.ts#L13-L26)
- [server.ts](file://src/canvas-host/server.ts#L301-L379)
- [canvas-capability.ts](file://src/gateway/canvas-capability.ts#L42-L87)

## 详细组件分析

### 组件一：Canvas Host（HTTP + WebSocket）
- 职责
  - 提供静态资源服务，自动注入 WebSocket 客户端以支持热重载。
  - 处理 HTTP 请求与 WebSocket 升级，维护连接集合并向所有连接广播 reload。
  - 支持 A2UI 资产托管，按不同运行环境定位 a2ui 目录并返回资源。
- 关键特性
  - 热重载：基于 chokidar 监听根目录变化，去抖后向所有 WebSocket 客户端广播 reload。
  - 安全：仅允许 GET/HEAD；对非 HTML 文件设置 Cache-Control=no-store。
  - 可扩展：支持自定义 basePath，便于多实例或多命名空间部署。
- 错误处理
  - 监视器错误会记录日志并禁用热重载，避免影响主流程。
  - 404/405/500 状态码明确响应错误类型。

```mermaid
flowchart TD
Start(["请求进入"]) --> CheckUpgrade["是否 WebSocket 升级?"]
CheckUpgrade --> |是| Upgrade["升级到 WebSocket"]
CheckUpgrade --> |否| ParseURL["解析 URL 与 basePath"]
ParseURL --> ResolveFile["安全解析文件路径"]
ResolveFile --> Found{"找到文件?"}
Found --> |否| NotFound["返回 404/405/500"]
Found --> |是| MimeType["检测 MIME 类型"]
MimeType --> IsHTML{"是否 HTML?"}
IsHTML --> |是| InjectWS["注入 WebSocket 客户端"]
IsHTML --> |否| ServeAsset["直接返回资源"]
InjectWS --> End(["结束"])
ServeAsset --> End
Upgrade --> Broadcast["建立连接并广播 reload"]
Broadcast --> End
```

**图表来源**
- [server.ts](file://src/canvas-host/server.ts#L287-L397)
- [a2ui.ts](file://src/canvas-host/a2ui.ts#L142-L210)
- [file-resolver.ts](file://src/canvas-host/file-resolver.ts#L11-L51)

**章节来源**
- [server.ts](file://src/canvas-host/server.ts#L205-L479)
- [a2ui.ts](file://src/canvas-host/a2ui.ts#L19-L79)
- [file-resolver.ts](file://src/canvas-host/file-resolver.ts#L1-L51)

### 组件二：文件解析与安全策略
- 职责：将 URL 映射到根目录内文件，防止路径穿越与符号链接访问。
- 策略
  - 对 URL 进行解码与 POSIX 归一化，拒绝包含 .. 的路径。
  - 自动补全目录末尾的 index.html。
  - 忽略符号链接与目录项，确保只读取真实文件。
- 性能：使用 lstat 判断文件类型，减少不必要的 IO。

**章节来源**
- [file-resolver.ts](file://src/canvas-host/file-resolver.ts#L5-L51)

### 组件三：Canvas 能力令牌与作用域 URL
- 能力令牌：随机生成 base64url 字符串，有效期约 10 分钟。
- 作用域 URL：将原始路径重写为 /__openclaw__/cap/{token}/...，并在查询参数中注入 oc_cap。
- 规范化：支持从路径或查询参数提取 token，校验 malformed 场景。

```mermaid
flowchart TD
Raw["输入原始 URL"] --> Parse["解析 URL 结构"]
Parse --> CheckPrefix{"是否以 /__openclaw__/cap 开头?"}
CheckPrefix --> |是| Extract["从路径提取 token 并重写为标准路径"]
CheckPrefix --> |否| UseQuery["从查询参数获取 oc_cap"]
Extract --> Build["构建带 token 的受限路径"]
UseQuery --> Build
Build --> Output["规范化后的 URL 与 capability"]
```

**图表来源**
- [canvas-capability.ts](file://src/gateway/canvas-capability.ts#L42-L87)

**章节来源**
- [canvas-capability.ts](file://src/gateway/canvas-capability.ts#L1-L88)

### 组件四：Agent Canvas 工具与 CLI
- Agent 工具
  - 统一动作：present/hide/navigate/eval/snapshot/a2ui_push/a2ui_reset。
  - 参数校验：TypeBox Schema，严格约束必填与可选字段。
  - 截图：将 base64 图像写入临时文件并返回图片结果。
- CLI 命令
  - 提供 snapshot/present/hide/navigate/eval/a2ui push/reset 子命令。
  - 支持超时控制与 JSON 输出，便于自动化集成。

```mermaid
sequenceDiagram
participant Dev as "开发者/Agent"
participant CLI as "CLI 命令"
participant Tool as "Canvas 工具"
participant RPC as "RPC 调用"
participant Node as "节点"
Dev->>CLI : canvas present --node <id> --target <url>
CLI->>Tool : 解析参数并构造调用
Tool->>RPC : node.invoke(canvas.present, {url, placement})
RPC->>Node : 执行 present
Node-->>Dev : 返回执行结果
```

**图表来源**
- [canvas-tool.ts](file://src/agents/tools/canvas-tool.ts#L88-L134)
- [register.canvas.ts](file://src/cli/nodes-cli/register.canvas.ts#L89-L116)

**章节来源**
- [canvas-tool.ts](file://src/agents/tools/canvas-tool.ts#L1-L216)
- [register.canvas.ts](file://src/cli/nodes-cli/register.canvas.ts#L1-L246)
- [nodes-canvas.ts](file://src/cli/nodes-canvas.ts#L1-L25)

### 组件五：跨平台节点实现（macOS/iOS/Android）
- macOS
  - 窗口与面板布局、WebView 容器、A2UI 消息桥接与方案处理器。
- iOS
  - RootCanvas、CanvasViewController（对应节点侧实现）、WebView 渲染。
- Android
  - CanvasController 负责呈现与交互，OpenClawCanvasA2UIAction 协议桥接，CanvasScreen UI 展示。

```mermaid
classDiagram
class CanvasWindow {
+窗口尺寸与最小尺寸
+面板模式
}
class CanvasSchemeHandler {
+处理自定义协议
}
class CanvasA2UIActionMessageHandler {
+接收并转发 A2UI 动作
}
class CanvasController {
+Android Canvas 控制器
}
class OpenClawCanvasA2UIAction {
+Android 桥接接口
}
class CanvasScreen {
+Android UI 屏幕
}
CanvasWindow --> CanvasSchemeHandler : "使用"
CanvasSchemeHandler --> CanvasA2UIActionMessageHandler : "转发"
CanvasController --> OpenClawCanvasA2UIAction : "调用"
CanvasScreen --> CanvasController : "绑定"
```

**图表来源**
- [CanvasWindow.swift](file://apps/macos/Sources/OpenClaw/CanvasWindow.swift#L5-L31)
- [CanvasSchemeHandler.swift](file://apps/macos/Sources/OpenClaw/CanvasSchemeHandler.swift)
- [CanvasA2UIActionMessageHandler.swift](file://apps/macos/Sources/OpenClaw/CanvasA2UIActionMessageHandler.swift)
- [CanvasController.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CanvasController.kt)
- [OpenClawCanvasA2UIAction.kt](file://apps/android/app/src/main/java/ai/openclaw/app/protocol/OpenClawCanvasA2UIAction.kt)
- [CanvasScreen.kt](file://apps/android/app/src/main/java/ai/openclaw/app/ui/CanvasScreen.kt)

**章节来源**
- [CanvasWindow.swift](file://apps/macos/Sources/OpenClaw/CanvasWindow.swift#L1-L32)
- [CanvasSchemeHandler.swift](file://apps/macos/Sources/OpenClaw/CanvasSchemeHandler.swift)
- [CanvasA2UIActionMessageHandler.swift](file://apps/macos/Sources/OpenClaw/CanvasA2UIActionMessageHandler.swift)
- [CanvasController.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CanvasController.kt)
- [OpenClawCanvasA2UIAction.kt](file://apps/android/app/src/main/java/ai/openclaw/app/protocol/OpenClawCanvasA2UIAction.kt)
- [CanvasScreen.kt](file://apps/android/app/src/main/java/ai/openclaw/app/ui/CanvasScreen.kt)

### 组件六：A2UI 资产与复制脚本
- A2UI 资产托管：Canvas Host 提供 /__openclaw__/a2ui 路径，自动注入 WebSocket 客户端以支持热重载。
- 资产定位：多候选路径，兼容源码与打包环境。
- 复制脚本：用于将 A2UI 资产复制到 Canvas Host 可访问位置，便于开发调试。

**章节来源**
- [a2ui.ts](file://src/canvas-host/a2ui.ts#L19-L79)
- [canvas-a2ui-copy.ts](file://scripts/canvas-a2ui-copy.ts)

## 依赖关系分析
- Canvas Host 依赖
  - chokidar：文件监视与热重载。
  - ws：WebSocket 服务器，用于广播 reload。
  - mime 检测：根据扩展名确定 Content-Type。
- 网关与节点
  - 能力令牌与作用域 URL 由网关生成并下发至节点。
  - 节点 WebView 通过自定义协议与原生桥接交互。
- Agent 与 CLI
  - Agent 工具通过网关 RPC 调用节点命令。
  - CLI 命令封装 RPC 调用，提供便捷的命令行体验。

```mermaid
graph LR
Agent["Agent 工具"] --> RPC["网关 RPC"]
RPC --> Node["节点 WebView"]
Node --> Host["Canvas Host(HTTP)"]
Host --> WS["WebSocket 服务器"]
Host --> FS["文件系统"]
Host --> MIME["MIME 检测"]
Host --> A2UI["A2UI 资产"]
Cap["能力令牌/作用域 URL"] --> Host
Cap --> Node
```

**图表来源**
- [canvas-tool.ts](file://src/agents/tools/canvas-tool.ts#L99-L105)
- [server.ts](file://src/canvas-host/server.ts#L261-L285)
- [canvas-capability.ts](file://src/gateway/canvas-capability.ts#L20-L40)

**章节来源**
- [server.ts](file://src/canvas-host/server.ts#L1-L479)
- [canvas-capability.ts](file://src/gateway/canvas-capability.ts#L1-L88)

## 性能考虑
- 热重载去抖：默认 75ms 去抖，避免频繁刷新导致的性能抖动。
- 监视器稳定性：awaitWriteFinish 配置提升写入完成判断精度，polling 模式适配测试环境。
- 缓存策略：非 HTML 资源按 MIME 返回，HTML 资源设置 no-store 以避免缓存干扰开发。
- 路径解析：安全检查与 lstat 判断减少无效 IO。

[本节为通用性能建议，不直接分析具体文件]

## 故障排查指南
- 白屏或内容未加载
  - 检查网关绑定模式与实际使用的主机名是否一致。
  - 使用 curl 直接访问 Canvas URL 验证服务可用性。
- “node required”或“node not connected”
  - 确保指定正确的节点 ID 或名称，并确认节点在线。
- 内容未更新
  - 确认 liveReload 启用且文件位于根目录。
  - 查看监视器错误日志，必要时禁用热重载或缩小根目录范围。
- A2UI 资产缺失
  - 确认 A2UI 目录存在 index.html 与 bundle 文件。
  - 使用复制脚本将资产放置到 Canvas Host 可访问路径。

**章节来源**
- [SKILL.md](file://skills/canvas/SKILL.md#L151-L180)
- [a2ui.ts](file://src/canvas-host/a2ui.ts#L165-L171)
- [server.ts](file://src/canvas-host/server.ts#L276-L285)

## 结论
Canvas 系统通过“主机-网关-节点”的清晰分层，实现了跨平台的实时可视化与动态 UI 渲染。其核心优势在于：
- 简洁的 HTTP + WebSocket 架构，易于部署与扩展；
- 能力令牌与作用域 URL 提供细粒度的安全控制；
- Agent 工具与 CLI 命令统一了操作入口，便于自动化与协作；
- A2UI 资产托管与热重载显著提升开发效率。

## 附录

### 使用方法与配置要点
- 配置文件
  - canvasHost.enabled/port/root/liveReload 与 gateway.bind。
- 基本流程
  - 准备 HTML 文件于 canvas root。
  - 获取绑定主机名并拼接 /__openclaw__/canvas 路径。
  - 通过 CLI 或 Agent 工具调用 present/hide/navigate/eval/snapshot/a2ui_push/a2ui_reset。
- 权限与安全
  - 使用 oc_cap 限定访问范围，避免越权访问。
  - 仅在受信网络或 Tailscale 下启用外网访问。

**章节来源**
- [SKILL.md](file://skills/canvas/SKILL.md#L58-L150)
- [canvas-capability.ts](file://src/gateway/canvas-capability.ts#L20-L40)

### 实际应用场景
- 数据可视化：将生成的 HTML/D3 图表推送到节点 Canvas 展示。
- 文档渲染：将 Markdown/PDF 渲染为 HTML 并在 Canvas 中打开。
- 实时协作：通过 WebSocket 广播更新，实现多节点同步显示。
- 用户界面生成：A2UI JSONL 推送动态 UI 组件，支持交互与反馈。

**章节来源**
- [SKILL.md](file://skills/canvas/SKILL.md#L7-L12)
- [register.canvas.ts](file://src/cli/nodes-cli/register.canvas.ts#L189-L244)