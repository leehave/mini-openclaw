# Canvas A2UI 系统

<cite>
**本文引用的文件**
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIAction.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIAction.swift)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UICommands.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UICommands.swift)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIJSONL.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIJSONL.swift)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasCommands.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasCommands.swift)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasCommandParams.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasCommandParams.swift)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/WebViewJavaScriptSupport.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/WebViewJavaScriptSupport.swift)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/Resources/CanvasScaffold/scaffold.html](file://apps/shared/OpenClawKit/Sources/OpenClawKit/Resources/CanvasScaffold/scaffold.html)
- [apps/shared/OpenClawKit/Package.swift](file://apps/shared/OpenClawKit/Package.swift)
- [src/canvas-host/a2ui.ts](file://src/canvas-host/a2ui.ts)
- [src/canvas-host/server.ts](file://src/canvas-host/server.ts)
- [src/canvas-host/file-resolver.ts](file://src/canvas-host/file-resolver.ts)
- [src/canvas-host/a2ui/index.html](file://src/canvas-host/a2ui/index.html)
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
本文件系统化梳理 Canvas A2UI 系统：从 Canvas 主机架构、A2UI 渲染引擎到图形界面生成机制，覆盖 Canvas 文件解析、UI 组件渲染与事件处理、模板系统、样式定制与响应式设计，并提供开发示例、性能优化策略与调试技巧，以及自定义 UI 组件开发、主题定制与跨平台兼容性指南。

## 项目结构
Canvas A2UI 系统由三部分组成：
- Swift SDK（OpenClawKit）：定义命令、参数、动作格式化、JSONL 解析与 WebView 调用桥接。
- Canvas 主机（Node.js）：提供静态资源服务、热重载、WebSocket 升级与请求路由。
- HTML 模板与样式：提供 Canvas 基础骨架、平台适配与调试状态显示。

```mermaid
graph TB
subgraph "Swift SDKOpenClawKit"
S1["CanvasA2UIAction.swift"]
S2["CanvasA2UICommands.swift"]
S3["CanvasA2UIJSONL.swift"]
S4["CanvasCommands.swift"]
S5["CanvasCommandParams.swift"]
S6["WebViewJavaScriptSupport.swift"]
S7["scaffold.html"]
end
subgraph "Canvas 主机Node.js"
N1["server.ts"]
N2["a2ui.ts"]
N3["file-resolver.ts"]
N4["a2ui/index.html"]
end
S1 --> N1
S2 --> N1
S3 --> N1
S4 --> N1
S5 --> N1
S6 --> N1
S7 --> N1
N1 --> N2
N1 --> N3
N2 --> N4
```

图表来源
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIAction.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIAction.swift#L1-L105)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UICommands.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UICommands.swift#L1-L27)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIJSONL.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIJSONL.swift#L1-L82)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasCommands.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasCommands.swift#L1-L10)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasCommandParams.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasCommandParams.swift#L1-L77)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/WebViewJavaScriptSupport.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/WebViewJavaScriptSupport.swift#L1-L58)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/Resources/CanvasScaffold/scaffold.html](file://apps/shared/OpenClawKit/Sources/OpenClawKit/Resources/CanvasScaffold/scaffold.html#L1-L226)
- [src/canvas-host/server.ts](file://src/canvas-host/server.ts#L1-L479)
- [src/canvas-host/a2ui.ts](file://src/canvas-host/a2ui.ts#L1-L210)
- [src/canvas-host/file-resolver.ts](file://src/canvas-host/file-resolver.ts#L1-L51)
- [src/canvas-host/a2ui/index.html](file://src/canvas-host/a2ui/index.html#L1-L308)

章节来源
- [apps/shared/OpenClawKit/Package.swift](file://apps/shared/OpenClawKit/Package.swift#L1-L62)

## 核心组件
- 动作与消息格式化：在 Swift 中将用户动作封装为标准化字符串，便于注入到 WebView 并回传到主机。
- 命令与参数：定义 Canvas 与 A2UI 的推送、重置、导航、JS 执行、快照等命令及参数模型。
- JSONL 解析：严格校验 A2UI v0.8 消息集，支持从 JSONL 流解码与数组编码。
- WebView 桥接：在 WKWebView 中注入调试状态与安全调用 JS 的工具方法。
- Canvas 主机：提供静态资源服务、自动注入热重载脚本、WebSocket 升级与文件解析器。
- HTML 模板：提供基础画布、状态面板、平台适配与样式变量。

章节来源
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIAction.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIAction.swift#L1-L105)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UICommands.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UICommands.swift#L1-L27)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIJSONL.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIJSONL.swift#L1-L82)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasCommands.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasCommands.swift#L1-L10)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasCommandParams.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasCommandParams.swift#L1-L77)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/WebViewJavaScriptSupport.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/WebViewJavaScriptSupport.swift#L1-L58)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/Resources/CanvasScaffold/scaffold.html](file://apps/shared/OpenClawKit/Sources/OpenClawKit/Resources/CanvasScaffold/scaffold.html#L1-L226)
- [src/canvas-host/a2ui.ts](file://src/canvas-host/a2ui.ts#L1-L210)
- [src/canvas-host/server.ts](file://src/canvas-host/server.ts#L1-L479)
- [src/canvas-host/file-resolver.ts](file://src/canvas-host/file-resolver.ts#L1-L51)
- [src/canvas-host/a2ui/index.html](file://src/canvas-host/a2ui/index.html#L1-L308)

## 架构总览
Canvas A2UI 的端到端流程如下：
- 客户端（iOS/Android WebView）通过注入的桥接脚本发送用户动作到主机。
- 主机解析动作并触发 A2UI 推送或重置命令。
- A2UI JSONL 数据流经解析器验证后进入渲染管线。
- HTML 模板与样式在 Canvas 上绘制 UI，支持调试状态与平台适配。

```mermaid
sequenceDiagram
participant App as "应用 WebView"
participant Host as "Canvas 主机(server.ts)"
participant A2UI as "A2UI 注入(a2ui.ts)"
participant HTML as "模板与样式(index.html/scaffold.html)"
participant Renderer as "渲染管线"
App->>A2UI : "注入桥接脚本<br/>postMessage/sendUserAction"
App->>Host : "HTTP 请求 /__openclaw__/a2ui/*"
Host->>A2UI : "返回带热重载的 HTML"
Host-->>App : "HTML + WebSocket 升级"
App->>Host : "发送用户动作(JSON)"
Host->>Host : "格式化动作/校验 JSONL"
Host->>Renderer : "推送/重置 A2UI"
Renderer-->>HTML : "更新 DOM/Canvas"
HTML-->>App : "调试状态与平台样式"
```

图表来源
- [src/canvas-host/server.ts](file://src/canvas-host/server.ts#L301-L379)
- [src/canvas-host/a2ui.ts](file://src/canvas-host/a2ui.ts#L142-L209)
- [src/canvas-host/a2ui/index.html](file://src/canvas-host/a2ui/index.html#L227-L307)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/Resources/CanvasScaffold/scaffold.html](file://apps/shared/OpenClawKit/Sources/OpenClawKit/Resources/CanvasScaffold/scaffold.html#L145-L225)

## 详细组件分析

### 组件一：动作与消息格式化（Swift）
- 功能要点
  - 提供提取动作名、清理标签值、压缩 JSON、格式化代理消息等能力。
  - 生成标准化字符串，包含 action、session、surface、component、host、instance 与上下文。
  - 生成 JS 回调以通知前端动作执行结果。
- 关键路径
  - [extractActionName](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIAction.swift#L40-L49)
  - [sanitizeTagValue](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIAction.swift#L51-L58)
  - [compactJSON/formatAgentMessage](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIAction.swift#L60-L81)
  - [jsDispatchA2UIActionStatus](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIAction.swift#L83-L103)

```mermaid
flowchart TD
Start(["输入用户动作字典"]) --> Extract["提取动作名<br/>extractActionName"]
Extract --> Sanitize["清理标签值<br/>sanitizeTagValue"]
Sanitize --> Compact["压缩 JSON<br/>compactJSON"]
Compact --> Format["格式化代理消息<br/>formatAgentMessage"]
Format --> JS["生成 JS 回调<br/>jsDispatchA2UIActionStatus"]
JS --> End(["输出用于 WebView 的字符串"])
```

图表来源
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIAction.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIAction.swift#L40-L103)

章节来源
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIAction.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIAction.swift#L1-L105)

### 组件二：命令与参数（Swift）
- 命令枚举
  - canvas.a2ui.push：向设备 Canvas 推送 A2UI 内容。
  - canvas.a2ui.pushJSONL：向设备 Canvas 推送 JSONL。
  - canvas.a2ui.reset：重置 A2UI 渲染器状态。
- 参数模型
  - Push/PushJSONL：分别携带消息数组与 JSONL 字符串。
  - Canvas 基础命令：present/hide/navigate/evalJS/snapshot 及对应参数。
- 关键路径
  - [OpenClawCanvasA2UICommand](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UICommands.swift#L3-L10)
  - [OpenClawCanvasA2UIPushParams](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UICommands.swift#L12-L18)
  - [OpenClawCanvasA2UIPushJSONLParams](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UICommands.swift#L20-L26)
  - [OpenClawCanvasCommand](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasCommands.swift#L3-L9)
  - [OpenClawCanvasPresentParams/Placement/Eval/Snapshot](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasCommandParams.swift#L25-L76)

章节来源
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UICommands.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UICommands.swift#L1-L27)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasCommands.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasCommands.swift#L1-L10)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasCommandParams.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasCommandParams.swift#L1-L77)

### 组件三：JSONL 解析与校验（Swift）
- 功能要点
  - 将文本按行解析为 AnyCodable 对象，记录行号。
  - 校验 A2UI v0.8 消息集合：仅允许 beginRendering、surfaceUpdate、dataModelUpdate、deleteSurface；禁止 v0.9 的 createSurface。
  - 支持将消息数组编码为 JSON 字符串。
- 关键路径
  - [parse/validateV0_8/decodeMessagesFromJSONL](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIJSONL.swift#L14-L70)
  - [encodeMessagesJSONArray](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIJSONL.swift#L72-L80)

```mermaid
flowchart TD
In(["输入 JSONL 文本"]) --> Parse["逐行解析为 AnyCodable<br/>parse"]
Parse --> Validate["校验 v0.8 合法性<br/>validateV0_8"]
Validate --> |通过| Decode["映射为消息数组<br/>decodeMessagesFromJSONL"]
Validate --> |失败| Throw["抛出错误含行号与原因"]
Decode --> Out(["输出消息数组"])
```

图表来源
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIJSONL.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIJSONL.swift#L14-L70)

章节来源
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIJSONL.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIJSONL.swift#L1-L82)

### 组件四：WebView 桥接与调试（Swift）
- 功能要点
  - 在 WKWebView 中注入调试状态开关与状态文案设置。
  - 安全地将字符串转义为 JS 字面量。
  - 异步执行 JS 并返回字符串结果。
- 关键路径
  - [applyDebugStatus](file://apps/shared/OpenClawKit/Sources/OpenClawKit/WebViewJavaScriptSupport.swift#L6-L28)
  - [evaluateToString](file://apps/shared/OpenClawKit/Sources/OpenClawKit/WebViewJavaScriptSupport.swift#L31-L45)
  - [jsValue](file://apps/shared/OpenClawKit/Sources/OpenClawKit/WebViewJavaScriptSupport.swift#L47-L56)

章节来源
- [apps/shared/OpenClawKit/Sources/OpenClawKit/WebViewJavaScriptSupport.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/WebViewJavaScriptSupport.swift#L1-L58)

### 组件五：Canvas 主机（Node.js）
- 功能要点
  - 提供静态资源服务与自动注入热重载脚本。
  - 支持 WebSocket 升级，实现文件变更时的自动刷新。
  - 安全解析 URL 路径，避免越权访问。
- 关键路径
  - [handleA2uiHttpRequest](file://src/canvas-host/a2ui.ts#L142-L209)
  - [injectCanvasLiveReload](file://src/canvas-host/a2ui.ts#L81-L140)
  - [resolveFileWithinRoot](file://src/canvas-host/file-resolver.ts#L11-L50)
  - [createCanvasHostHandler/startCanvasHost](file://src/canvas-host/server.ts#L205-L397)

```mermaid
sequenceDiagram
participant Client as "客户端"
participant Server as "HTTP 服务器(server.ts)"
participant A2UI as "A2UI 处理器(a2ui.ts)"
participant Resolver as "文件解析(file-resolver.ts)"
Client->>Server : "GET /__openclaw__/a2ui/*"
Server->>A2UI : "委托处理 A2UI 请求"
A2UI->>Resolver : "解析相对路径并打开文件"
Resolver-->>A2UI : "返回真实路径与句柄"
A2UI-->>Server : "读取内容并注入热重载脚本"
Server-->>Client : "返回 HTML/资源"
Note over Server : "WebSocket 升级用于热重载"
```

图表来源
- [src/canvas-host/server.ts](file://src/canvas-host/server.ts#L301-L379)
- [src/canvas-host/a2ui.ts](file://src/canvas-host/a2ui.ts#L142-L209)
- [src/canvas-host/file-resolver.ts](file://src/canvas-host/file-resolver.ts#L11-L50)

章节来源
- [src/canvas-host/a2ui.ts](file://src/canvas-host/a2ui.ts#L1-L210)
- [src/canvas-host/server.ts](file://src/canvas-host/server.ts#L1-L479)
- [src/canvas-host/file-resolver.ts](file://src/canvas-host/file-resolver.ts#L1-L51)

### 组件六：HTML 模板与样式（Swift/Node）
- Swift 资源模板（scaffold.html）
  - 设置 viewport、平台数据属性、背景动画、Canvas 与状态面板结构。
  - 注入调试状态控制与尺寸适配逻辑。
- Node A2UI 模板（a2ui/index.html）
  - 引入样式变量、容器 openclaw-a2ui-host、Canvas 与状态面板。
  - 加载 a2ui.bundle.js 并初始化全局 __openclaw API。
- 关键路径
  - [scaffold.html](file://apps/shared/OpenClawKit/Sources/OpenClawKit/Resources/CanvasScaffold/scaffold.html#L1-L226)
  - [a2ui/index.html](file://src/canvas-host/a2ui/index.html#L1-L308)

章节来源
- [apps/shared/OpenClawKit/Sources/OpenClawKit/Resources/CanvasScaffold/scaffold.html](file://apps/shared/OpenClawKit/Sources/OpenClawKit/Resources/CanvasScaffold/scaffold.html#L1-L226)
- [src/canvas-host/a2ui/index.html](file://src/canvas-host/a2ui/index.html#L1-L308)

## 依赖关系分析
- Swift SDK 依赖
  - OpenClawProtocol：协议与模型基座。
  - ElevenLabsKit：语音相关能力（在 OpenClawKit 中引入）。
  - Textual：在 macOS/iOS 平台启用聊天 UI 组件（与 Canvas 互补）。
- Canvas 主机
  - 使用 ws、chokidar 实现 WebSocket 与文件监控。
  - 通过 MIME 检测与安全文件打开保障资源服务。

```mermaid
graph LR
OC["OpenClawKit"] --> OP["OpenClawProtocol"]
OC --> ELK["ElevenLabsKit"]
OCU["OpenClawChatUI"] --> OC
OCU --> TXT["Textual"]
HS["server.ts"] --> WS["ws"]
HS --> CK["chokidar"]
HS --> FR["file-resolver.ts"]
HS --> AT["a2ui.ts"]
AT --> IDX["a2ui/index.html"]
```

图表来源
- [apps/shared/OpenClawKit/Package.swift](file://apps/shared/OpenClawKit/Package.swift#L16-L52)
- [src/canvas-host/server.ts](file://src/canvas-host/server.ts#L1-L12)
- [src/canvas-host/a2ui.ts](file://src/canvas-host/a2ui.ts#L1-L6)
- [src/canvas-host/file-resolver.ts](file://src/canvas-host/file-resolver.ts#L1-L3)

章节来源
- [apps/shared/OpenClawKit/Package.swift](file://apps/shared/OpenClawKit/Package.swift#L1-L62)

## 性能考虑
- 资源加载
  - 静态资源禁用缓存（no-store），确保开发期可即时更新。
  - 仅在 HTML 返回时注入热重载脚本，减少非必要开销。
- 文件监控
  - 使用 awaitWriteFinish 降低频繁写入导致的重复广播。
  - 测试模式下缩短稳定阈值与轮询间隔，提升反馈速度。
- 渲染与调试
  - Canvas 尺寸根据 devicePixelRatio 计算，避免模糊。
  - 调试状态面板按需显示，避免常驻 DOM 带来的布局压力。
- JSONL 处理
  - 逐行解析与严格校验，避免一次性大对象带来的内存峰值。
  - 编码阶段进行 UTF-8 校验，防止异常序列化。

章节来源
- [src/canvas-host/server.ts](file://src/canvas-host/server.ts#L224-L285)
- [src/canvas-host/a2ui.ts](file://src/canvas-host/a2ui.ts#L188-L200)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIJSONL.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIJSONL.swift#L72-L80)

## 故障排查指南
- A2UI 资产未找到
  - 现象：返回 503 A2UI assets not found。
  - 排查：确认 a2ui 目录存在 index.html 与 a2ui.bundle.js；检查工作目录与候选路径。
  - 关键路径：[resolveA2uiRootReal](file://src/canvas-host/a2ui.ts#L61-L79)
- JSONL 版本不兼容
  - 现象：提示使用了 v0.9 的 createSurface 或包含未知字段。
  - 排查：确保只使用 beginRendering、surfaceUpdate、dataModelUpdate、deleteSurface。
  - 关键路径：[validateV0_8](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIJSONL.swift#L29-L64)
- WebSocket 升级失败
  - 现象：/__openclaw__/ws 返回 426 或 404。
  - 排查：确认请求为 upgrade 且路径正确；检查 liveReload 开关。
  - 关键路径：[handleUpgrade](file://src/canvas-host/server.ts#L287-L299)
- 跨平台桥接问题
  - 现象：openclawCanvasA2UIAction.postMessage 不存在。
  - 排查：确认注入脚本已生效；检查 iOS/Android 平台分支。
  - 关键路径：[injectCanvasLiveReload](file://src/canvas-host/a2ui.ts#L81-L140)

章节来源
- [src/canvas-host/a2ui.ts](file://src/canvas-host/a2ui.ts#L142-L209)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIJSONL.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIJSONL.swift#L29-L64)
- [src/canvas-host/server.ts](file://src/canvas-host/server.ts#L287-L299)
- [src/canvas-host/a2ui.ts](file://src/canvas-host/a2ui.ts#L81-L140)

## 结论
Canvas A2UI 系统通过 Swift SDK 的动作格式化与命令体系、Node.js Canvas 主机的资源服务与热重载、以及 HTML 模板与样式的统一渲染，构建了跨平台、可扩展、易调试的图形界面生成方案。结合严格的 JSONL 校验与安全文件解析，系统在开发体验与运行稳定性之间取得平衡。建议在实际工程中遵循模板系统与样式变量约定，充分利用调试状态与热重载能力，持续优化渲染性能与交互体验。

## 附录
- 开发示例（步骤说明）
  - 在 Swift 中构造用户动作并调用格式化函数，生成标准化字符串。
  - 通过 WebViewJavaScriptSupport 在 WKWebView 中注入调试状态与状态文案。
  - 在 Node.js Canvas 主机中启动服务，访问 /__openclaw__/a2ui/* 获取带热重载的页面。
  - 使用 JSONL 解析器校验并解码 A2UI 消息，驱动渲染。
- 自定义 UI 组件开发
  - 基于 openclaw-a2ui-host 容器与样式变量进行布局与主题适配。
  - 保持组件 ID 与 host/instance 规范，确保动作路由正确。
- 主题定制与响应式设计
  - 利用 :root[data-platform="android"] 与 CSS 变量实现平台差异化。
  - 使用媒体查询与视口单位适配不同屏幕尺寸。
- 跨平台兼容性
  - iOS 使用 window.webkit.messageHandlers，Android 使用 window.openclawCanvasA2UIAction。
  - 通过注入脚本统一桥接接口，屏蔽平台差异。