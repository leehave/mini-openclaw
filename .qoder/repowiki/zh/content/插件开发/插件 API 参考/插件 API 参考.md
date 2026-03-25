# 插件 API 参考

<cite>
**本文引用的文件**
- [index.ts](file://src/plugin-sdk/index.ts)
- [types.ts](file://src/plugins/types.ts)
- [runtime/types.ts](file://src/plugins/runtime/types.ts)
- [runtime/types-core.ts](file://src/plugins/runtime/types-core.ts)
- [runtime/types-channel.ts](file://src/plugins/runtime/types-channel.ts)
- [types.ts](file://src/channels/plugins/types.ts)
- [types.plugin.ts](file://src/channels/plugins/types.plugin.ts)
- [types.ts](file://src/acp/runtime/types.ts)
- [discord/index.ts](file://extensions/discord/index.ts)
- [telegram/index.ts](file://extensions/telegram/index.ts)
- [feishu/index.ts](file://extensions/feishu/index.ts)
</cite>

## 目录
1. [简介](#简介)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖关系分析](#依赖关系分析)
7. [性能考量](#性能考量)
8. [故障排查指南](#故障排查指南)
9. [结论](#结论)
10. [附录](#附录)

## 简介
本参考文档面向插件开发者，系统性梳理 OpenClaw 插件 API 的公开接口、类型定义与方法签名，覆盖插件运行时 API、配置 API、工具 API 与消息处理 API。文档同时提供参数说明、返回值类型、使用示例路径与最佳实践建议，并对错误码与异常处理进行说明，帮助开发者快速定位与高效使用。

## 项目结构
OpenClaw 的插件体系由“插件 SDK”、“插件运行时”、“通道适配器（Channel）”与“ACP 运行时”等模块组成。插件通过统一的 OpenClawPluginApi 注册工具、钩子、HTTP 路由、CLI 命令、服务与通道插件；运行时提供媒体、TTS/STT、事件、日志、状态等能力；通道插件封装各渠道（如 Discord、Telegram、Feishu 等）的能力；ACP 运行时为外部会话控制提供统一接口。

```mermaid
graph TB
subgraph "插件 SDK"
A["OpenClawPluginApi<br/>注册与上下文"]
B["OpenClawPluginConfigSchema<br/>配置校验与 UI 提示"]
C["OpenClawPluginRuntime<br/>运行时能力"]
end
subgraph "通道插件"
D["ChannelPlugin 接口<br/>适配各渠道能力"]
E["ChannelRuntime<br/>文本/回复/路由/分组/命令等"]
end
subgraph "ACP 运行时"
F["AcpRuntime 接口<br/>会话控制与事件流"]
end
A --> C
A --> D
C --> E
D --> E
A --> F
```

**图表来源**
- [index.ts](file://src/plugin-sdk/index.ts#L1-L806)
- [types.ts](file://src/plugins/types.ts#L263-L306)
- [types.plugin.ts](file://src/channels/plugins/types.plugin.ts#L49-L85)
- [types.ts](file://src/channels/plugins/types.ts#L1-L66)
- [types.ts](file://src/acp/runtime/types.ts#L111-L132)

**章节来源**
- [index.ts](file://src/plugin-sdk/index.ts#L1-L806)

## 核心组件
本节概述插件 API 的关键类型与职责边界，便于开发者建立整体认知。

- 插件 API（OpenClawPluginApi）
  - 职责：注册工具、钩子、HTTP 路由、CLI、服务、通道插件、网关方法、上下文解析与生命周期钩子。
  - 关键方法：registerTool、registerHook、registerHttpRoute、registerCli、registerService、registerChannel、registerGatewayMethod、registerCommand、registerContextEngine、resolvePath、on。
  - 参考路径：[types.ts](file://src/plugins/types.ts#L263-L306)

- 插件运行时（PluginRuntime）
  - 职责：提供子代理运行、等待、会话读取、删除；通道专用能力集合。
  - 子代理接口：subagent.run、waitForRun、getSessionMessages、getSession、deleteSession。
  - 通道接口：text、reply、routing、pairing、media、activity、session、mentions、reactions、groups、debounce、commands、以及各渠道专用方法。
  - 参考路径：[runtime/types.ts](file://src/plugins/runtime/types.ts#L51-L63)，[runtime/types-core.ts](file://src/plugins/runtime/types-core.ts#L10-L55)，[runtime/types-channel.ts](file://src/plugins/runtime/types-channel.ts#L16-L165)

- 通道插件（ChannelPlugin）
  - 职责：声明渠道标识、元数据、能力集与适配器集合（认证、配置、出站、状态、心跳、提要、消息、代理提示、目录、解析器、动作、线程等）。
  - 参考路径：[types.plugin.ts](file://src/channels/plugins/types.plugin.ts#L49-L85)，[types.ts](file://src/channels/plugins/types.ts#L1-L66)

- ACP 运行时（AcpRuntime）
  - 职责：会话确保、回合执行、能力查询、状态获取、模式与配置项设置、诊断、取消与关闭。
  - 参考路径：[types.ts](file://src/acp/runtime/types.ts#L111-L132)

**章节来源**
- [types.ts](file://src/plugins/types.ts#L263-L306)
- [runtime/types.ts](file://src/plugins/runtime/types.ts#L51-L63)
- [runtime/types-core.ts](file://src/plugins/runtime/types-core.ts#L10-L55)
- [runtime/types-channel.ts](file://src/plugins/runtime/types-channel.ts#L16-L165)
- [types.plugin.ts](file://src/channels/plugins/types.plugin.ts#L49-L85)
- [types.ts](file://src/channels/plugins/types.ts#L1-L66)
- [types.ts](file://src/acp/runtime/types.ts#L111-L132)

## 架构总览
下图展示插件在系统中的位置与交互关系：插件通过 OpenClawPluginApi 注册能力；运行时提供媒体、TTS/STT、事件与日志；通道插件桥接不同渠道；ACP 运行时提供外部会话控制。

```mermaid
sequenceDiagram
participant Dev as "插件开发者"
participant API as "OpenClawPluginApi"
participant RT as "PluginRuntime"
participant CH as "ChannelPlugin"
participant ACP as "AcpRuntime"
Dev->>API : 注册工具/钩子/HTTP/CLI/服务/通道/网关方法
API->>RT : 访问运行时能力媒体/TTS/STT/事件/日志/状态
API->>CH : 注册通道插件并绑定运行时
API->>ACP : 注册/调用 ACP 会话控制
RT-->>Dev : 返回运行时结果子代理/会话/通道操作
```

**图表来源**
- [types.ts](file://src/plugins/types.ts#L263-L306)
- [runtime/types.ts](file://src/plugins/runtime/types.ts#L51-L63)
- [types.plugin.ts](file://src/channels/plugins/types.plugin.ts#L49-L85)
- [types.ts](file://src/acp/runtime/types.ts#L111-L132)

## 详细组件分析

### 插件运行时 API（PluginRuntime）
- 子代理运行
  - run(params): 启动一次子代理运行，返回 runId。
  - waitForRun(params): 等待指定 runId 完成，返回状态与可选错误。
  - getSessionMessages(params): 获取会话消息列表。
  - getSession(params)/deleteSession(params): 读取/删除会话（兼容/删除操作）。
  - 参数与返回类型参考：[runtime/types.ts](file://src/plugins/runtime/types.ts#L8-L49)

- 通道运行时能力（PluginRuntime.channel）
  - 文本：分块、控制命令检测、Markdown 表格处理等。
  - 回复：基于配置派发、打字态、入站上下文收尾、信封格式化等。
  - 路由：会话键构建、路由解析。
  - 配对：配对消息构建、允许来源读写、账户级配对请求。
  - 媒体：远程媒体抓取、本地保存。
  - 活动：通道活动记录与查询。
  - 会话：会话存储路径、更新时间、入站会话记录、最后路由更新。
  - 提及：提及正则构建与匹配。
  - 反应：是否确认反应、回复后移除确认反应。
  - 分组：组策略解析、是否需要提及。
  - 去抖：入站去抖构造与阈值解析。
  - 命令：授权计算、控制命令识别、是否处理文本命令。
  - 渠道专用：Discord、Slack、Telegram、Signal、iMessage、WhatsApp、LINE 等。
  - 参考路径：[runtime/types-channel.ts](file://src/plugins/runtime/types-channel.ts#L16-L165)

- 运行时核心能力（PluginRuntimeCore）
  - 版本、配置加载/写入、系统事件、心跳唤醒、命令执行、媒体工具、TTS/STT、内存工具、事件订阅、日志、状态目录解析。
  - 参考路径：[runtime/types-core.ts](file://src/plugins/runtime/types-core.ts#L10-L55)

```mermaid
classDiagram
class PluginRuntime {
+subagent.run(params) SubagentRunResult
+subagent.waitForRun(params) SubagentWaitResult
+subagent.getSessionMessages(params) SubagentGetSessionMessagesResult
+subagent.getSession(params) SubagentGetSessionResult
+subagent.deleteSession(params) void
+channel.text.*
+channel.reply.*
+channel.routing.*
+channel.pairing.*
+channel.media.*
+channel.activity.*
+channel.session.*
+channel.mentions.*
+channel.reactions.*
+channel.groups.*
+channel.debounce.*
+channel.commands.*
+channel.discord.*
+channel.slack.*
+channel.telegram.*
+channel.signal.*
+channel.imessage.*
+channel.whatsapp.*
+channel.line.*
}
class PluginRuntimeCore {
+version string
+config.loadConfig()
+config.writeConfigFile()
+system.enqueueSystemEvent()
+system.requestHeartbeatNow()
+system.runCommandWithTimeout()
+system.formatNativeDependencyHint()
+media.loadWebMedia()
+media.detectMime()
+media.mediaKindFromMime()
+media.isVoiceCompatibleAudio()
+media.getImageMetadata()
+media.resizeToJpeg()
+tts.textToSpeechTelephony()
+stt.transcribeAudioFile()
+tools.createMemoryGetTool()
+tools.createMemorySearchTool()
+tools.registerMemoryCli()
+events.onAgentEvent()
+events.onSessionTranscriptUpdate()
+logging.shouldLogVerbose()
+logging.getChildLogger(bindings, opts) RuntimeLogger
+state.resolveStateDir()
}
PluginRuntime --> PluginRuntimeCore : "组合"
```

**图表来源**
- [runtime/types.ts](file://src/plugins/runtime/types.ts#L51-L63)
- [runtime/types-core.ts](file://src/plugins/runtime/types-core.ts#L10-L55)
- [runtime/types-channel.ts](file://src/plugins/runtime/types-channel.ts#L16-L165)

**章节来源**
- [runtime/types.ts](file://src/plugins/runtime/types.ts#L8-L49)
- [runtime/types-core.ts](file://src/plugins/runtime/types-core.ts#L10-L55)
- [runtime/types-channel.ts](file://src/plugins/runtime/types-channel.ts#L16-L165)

### 配置 API（OpenClawPluginConfigSchema）
- 功能：提供配置安全解析（safeParse）、直接解析（parse）、验证（validate）、UI 提示（uiHints）、JSON Schema（jsonSchema）。
- 典型用途：插件配置校验、向 UI 展示标签、帮助信息、敏感字段标记。
- 参考路径：[types.ts](file://src/plugins/types.ts#L44-L56)

**章节来源**
- [types.ts](file://src/plugins/types.ts#L44-L56)

### 工具 API（OpenClawPluginToolContext 与工厂）
- 上下文字段：配置、工作空间、代理目录、代理 ID、会话键、会话 ID、消息通道、代理账户 ID、请求者发送方 ID、是否所有者、沙箱状态等。
- 工厂签名：(ctx: OpenClawPluginToolContext) => AnyAgentTool | AnyAgentTool[] | null | undefined
- 参考路径：[types.ts](file://src/plugins/types.ts#L58-L77)

**章节来源**
- [types.ts](file://src/plugins/types.ts#L58-L77)

### 消息处理 API（通道插件）
- 通道插件接口（ChannelPlugin）：声明渠道能力与适配器集合，包括认证、配置、出站、状态、心跳、消息、代理提示、目录、解析器、动作、线程等。
- 通道运行时（PluginRuntime.channel.*）：提供各渠道专用能力（如 Discord、Telegram、Slack、Signal、iMessage、WhatsApp、LINE）。
- 参考路径：[types.plugin.ts](file://src/channels/plugins/types.plugin.ts#L49-L85)，[types.ts](file://src/channels/plugins/types.ts#L1-L66)，[runtime/types-channel.ts](file://src/plugins/runtime/types-channel.ts#L16-L165)

```mermaid
classDiagram
class ChannelPlugin {
+id ChannelId
+meta ChannelMeta
+capabilities ChannelCapabilities
+config ConfigAdapter
+setup SetupAdapter
+pairing PairingAdapter
+security SecurityAdapter
+groups GroupAdapter
+mentions MentionAdapter
+outbound OutboundAdapter
+status StatusAdapter
+gateway GatewayAdapter
+auth AuthAdapter
+elevated ElevatedAdapter
+commands CommandAdapter
+streaming StreamingAdapter
+threading ThreadingAdapter
+messaging MessagingAdapter
+agentPrompt AgentPromptAdapter
+directory DirectoryAdapter
+resolver ResolverAdapter
+actions MessageActionAdapter
+heartbeat HeartbeatAdapter
+agentTools ChannelAgentToolFactory
}
class PluginRuntimeChannel {
+text.*
+reply.*
+routing.*
+pairing.*
+media.*
+activity.*
+session.*
+mentions.*
+reactions.*
+groups.*
+debounce.*
+commands.*
+discord.*
+slack.*
+telegram.*
+signal.*
+imessage.*
+whatsapp.*
+line.*
}
ChannelPlugin --> PluginRuntimeChannel : "绑定运行时"
```

**图表来源**
- [types.plugin.ts](file://src/channels/plugins/types.plugin.ts#L49-L85)
- [runtime/types-channel.ts](file://src/plugins/runtime/types-channel.ts#L16-L165)

**章节来源**
- [types.plugin.ts](file://src/channels/plugins/types.plugin.ts#L49-L85)
- [types.ts](file://src/channels/plugins/types.ts#L1-L66)
- [runtime/types-channel.ts](file://src/plugins/runtime/types-channel.ts#L16-L165)

### ACP 运行时 API（AcpRuntime）
- 方法：ensureSession、runTurn、getCapabilities、getStatus、setMode、setConfigOption、doctor、cancel、close。
- 事件与句柄：AcpRuntimeHandle、AcpRuntimeEvent、AcpRuntimeStatus、AcpRuntimeDoctorReport。
- 参考路径：[types.ts](file://src/acp/runtime/types.ts#L111-L132)

```mermaid
sequenceDiagram
participant P as "插件"
participant R as "AcpRuntime"
participant H as "AcpRuntimeHandle"
P->>R : ensureSession(input) -> H
P->>R : runTurn({handle, text, mode, requestId})
R-->>P : AsyncIterable<AcpRuntimeEvent>
P->>R : getStatus({handle})
R-->>P : AcpRuntimeStatus
P->>R : setMode({handle, mode})
P->>R : setConfigOption({handle, key, value})
P->>R : cancel({handle})
P->>R : close({handle})
```

**图表来源**
- [types.ts](file://src/acp/runtime/types.ts#L111-L132)

**章节来源**
- [types.ts](file://src/acp/runtime/types.ts#L111-L132)

### 使用示例（路径指引）
- 注册 Discord 通道插件：[discord/index.ts](file://extensions/discord/index.ts#L12-L16)
- 注册 Telegram 通道插件：[telegram/index.ts](file://extensions/telegram/index.ts#L11-L14)
- 注册 Feishu 通道插件与多类工具：[feishu/index.ts](file://extensions/feishu/index.ts#L53-L62)

**章节来源**
- [discord/index.ts](file://extensions/discord/index.ts#L12-L16)
- [telegram/index.ts](file://extensions/telegram/index.ts#L11-L14)
- [feishu/index.ts](file://extensions/feishu/index.ts#L53-L62)

## 依赖关系分析
- 插件 SDK 对运行时与通道插件的依赖：通过 OpenClawPluginApi 统一入口，运行时提供核心能力，通道插件提供渠道能力。
- 运行时对系统与媒体子系统的依赖：配置、进程、网络、媒体、TTS/STT、事件与日志等。
- 通道运行时对各渠道子系统的依赖：Discord、Slack、Telegram、Signal、iMessage、WhatsApp、LINE 的具体实现。

```mermaid
graph LR
SDK["OpenClawPluginApi"] --> RT["PluginRuntime"]
SDK --> CP["ChannelPlugin"]
RT --> CORE["PluginRuntimeCore"]
RT --> CH["PluginRuntimeChannel"]
CP --> CH
CH --> DISC["Discord"]
CH --> SLK["Slack"]
CH --> TGL["Telegram"]
CH --> SIG["Signal"]
CH --> IM["iMessage"]
CH --> WAPP["WhatsApp"]
CH --> LINE["LINE"]
```

**图表来源**
- [index.ts](file://src/plugin-sdk/index.ts#L1-L806)
- [types.ts](file://src/plugins/types.ts#L263-L306)
- [runtime/types.ts](file://src/plugins/runtime/types.ts#L51-L63)
- [runtime/types-core.ts](file://src/plugins/runtime/types-core.ts#L10-L55)
- [runtime/types-channel.ts](file://src/plugins/runtime/types-channel.ts#L16-L165)
- [types.plugin.ts](file://src/channels/plugins/types.plugin.ts#L49-L85)

**章节来源**
- [index.ts](file://src/plugin-sdk/index.ts#L1-L806)

## 性能考量
- 子代理运行与等待：合理设置超时与幂等键，避免重复运行与资源浪费。
- 会话消息读取：限制读取数量与范围，避免一次性加载过多历史消息。
- 媒体与语音：优先使用流式处理与缓存策略，减少重复下载与转码开销。
- 命令与去抖：根据渠道特性调整去抖阈值，平衡响应速度与资源消耗。
- 日志与事件：按需开启详细日志，避免高频写入影响性能。

## 故障排查指南
- 配置校验失败：检查 OpenClawPluginConfigSchema 的 safeParse/validate 输出，关注错误路径与消息。
- 运行时退出不可用：当运行时 exit 不可用时，使用 resolveRuntimeEnvWithUnavailableExit 提供替代错误信息。
- HTTP 请求限制：使用 webhook 内存守卫与请求体限制工具，避免过大或异常请求导致资源耗尽。
- SSRF 防护：启用 fetch-guard 与主机白名单策略，防止私有地址访问。
- 错误码与异常：结合 ACP 运行时 doctor 报告与运行时日志，定位会话控制与外部集成问题。

**章节来源**
- [types.ts](file://src/plugins/types.ts#L44-L56)
- [runtime.ts](file://src/plugin-sdk/runtime.ts#L34-L44)
- [webhook-memory-guards.ts](file://src/plugin-sdk/webhook-memory-guards.ts#L429-L435)
- [http-body.ts](file://src/plugin-sdk/http-body.ts#L419-L427)
- [ssrf.ts](file://src/plugin-sdk/ssrf.ts#L444-L448)
- [types.ts](file://src/acp/runtime/types.ts#L70-L76)

## 结论
OpenClaw 插件 API 以 OpenClawPluginApi 为核心，围绕运行时能力、通道适配与 ACP 控制形成完整的扩展框架。通过规范的类型定义与清晰的职责划分，开发者可以快速实现工具、钩子、HTTP 路由、CLI 命令、服务与通道插件，并在多渠道环境中稳定运行。建议在开发过程中遵循本文的参数说明、返回类型与最佳实践，结合示例路径进行对照实现。

## 附录
- 常用类型速查
  - OpenClawPluginApi：注册与上下文访问
  - PluginRuntime：子代理与通道运行时
  - ChannelPlugin：通道能力与适配器集合
  - AcpRuntime：外部会话控制
- 示例路径
  - Discord 插件注册：[discord/index.ts](file://extensions/discord/index.ts#L12-L16)
  - Telegram 插件注册：[telegram/index.ts](file://extensions/telegram/index.ts#L11-L14)
  - Feishu 插件注册与工具注册：[feishu/index.ts](file://extensions/feishu/index.ts#L53-L62)