# Pi 嵌入式运行时

<cite>
**本文引用的文件**
- [pi-embedded.ts](file://src/agents/pi-embedded.ts)
- [pi-embedded-runner/compact.ts](file://src/agents/pi-embedded-runner/compact.ts)
- [pi-embedded-runner/runs.ts](file://src/agents/pi-embedded-runner/runs.ts)
- [pi-embedded-runner/types.ts](file://src/agents/pi-embedded-runner/types.ts)
- [pi-embedded-runner/lanes.ts](file://src/agents/pi-embedded-runner/lanes.ts)
- [pi-embedded-runner/model.ts](file://src/agents/pi-embedded-runner/model.ts)
- [pi-embedded-runner/system-prompt.ts](file://src/agents/pi-embedded-runner/system-prompt.ts)
- [pi-embedded-runner/tool-split.ts](file://src/agents/pi-embedded-runner/tool-split.ts)
- [pi-embedded-runner/history.ts](file://src/agents/pi-embedded-runner/history.ts)
- [pi-embedded-runner/google.ts](file://src/agents/pi-embedded-runner/google.ts)
- [pi-embedded-runner/sandbox-info.ts](file://src/agents/pi-embedded-runner/sandbox-info.ts)
- [pi-embedded-runner/session-manager-cache.ts](file://src/agents/pi-embedded-runner/session-manager-cache.ts)
- [pi-embedded-runner/session-manager-init.ts](file://src/agents/pi-embedded-runner/session-manager-init.ts)
- [pi-embedded-runner/compaction-safety-timeout.ts](file://src/agents/pi-embedded-runner/compaction-safety-timeout.ts)
- [pi-embedded-runner/extensions.ts](file://src/agents/pi-embedded-runner/extensions.ts)
- [pi-embedded-runner/logger.ts](file://src/agents/pi-embedded-runner/logger.ts)
- [pi-embedded-runner/utils.ts](file://src/agents/pi-embedded-runner/utils.ts)
- [pi-embedded-runner/wait-for-idle-before-flush.ts](file://src/agents/pi-embedded-runner/wait-for-idle-before-flush.ts)
- [pi-embedded-runner/extra-params.ts](file://src/agents/pi-embedded-runner/extra-params.ts)
- [pi-embedded-runner/abort.ts](file://src/agents/pi-embedded-runner/abort.ts)
- [pi-embedded-runner/cache-ttl.ts](file://src/agents/pi-embedded-runner/cache-ttl.ts)
- [pi-embedded-runner/images.ts](file://src/agents/pi-embedded-runner/images.ts)
- [pi-embedded-runner/payloads.ts](file://src/agents/pi-embedded-runner/payloads.ts)
- [pi-embedded-runner/run/attempt.ts](file://src/agents/pi-embedded-runner/run/attempt.ts)
- [pi-embedded-runner/run/params.ts](file://src/agents/pi-embedded-runner/run/params.ts)
- [pi-embedded-runner/run/types.ts](file://src/agents/pi-embedded-runner/run/types.ts)
- [pi-embedded-subscribe.ts](file://src/agents/pi-embedded-subscribe.ts)
- [pi-embedded-subscribe.handlers.ts](file://src/agents/pi-embedded-subscribe.handlers.ts)
- [pi-embedded-subscribe.handlers.lifecycle.ts](file://src/agents/pi-embedded-subscribe.handlers.lifecycle.ts)
- [pi-embedded-block-chunker.ts](file://src/agents/pi-embedded-block-chunker.ts)
- [pi-embedded-messaging.ts](file://src/agents/pi-embedded-messaging.ts)
- [pi-embedded-helpers.ts](file://src/agents/pi-embedded-helpers.ts)
- [pi-tools.ts](file://src/agents/pi-tools.ts)
- [pi-tool-definition-adapter.ts](file://src/agents/pi-tool-definition-adapter.ts)
- [pi-settings.ts](file://src/agents/pi-settings.ts)
- [pi-extensions/compaction-safeguard.ts](file://src/agents/pi-extensions/compaction-safeguard.ts)
- [pi-extensions/context-pruning.ts](file://src/agents/pi-extensions/context-pruning.ts)
- [pi-extensions/context-pruning/runtime.ts](file://src/agents/pi-extensions/context-pruning/runtime.ts)
- [pi-extensions/compaction-safeguard-runtime.ts](file://src/agents/pi-extensions/compaction-safeguard-runtime.ts)
- [pi-embedded-runner.ts](file://src/agents/pi-embedded-runner.ts)
- [pi.md](file://docs/pi.md)
- [pi.md(zh-CN)](file://docs/zh-CN/pi.md)
- [raspberry-pi.md](file://docs/platforms/raspberry-pi.md)
- [gateway/server-node-subscriptions.ts](file://src/gateway/server-node-subscriptions.ts)
- [gateway/gateway-misc.test.ts](file://src/gateway/gateway-misc.test.ts)
- [assistant-identity.ts](file://ui/src/ui/assistant-identity.ts)
- [context-engine/types.ts](file://src/context-engine/types.ts)
- [agents/tools/cron-tool.ts](file://src/agents/tools/cron-tool.ts)
- [types/extension-api.d.ts](file://src/types/extension-api.d.ts)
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
本文件面向 Pi 嵌入式运行时的开发者与维护者，系统化阐述 OpenClaw 如何通过直接引入 pi SDK 的 AgentSession 来实现嵌入式 AI 智能体运行时。重点覆盖：
- 嵌入式运行器初始化、会话订阅与消息处理流程
- 嵌入式消息处理与流式响应机制
- 嵌入式助手身份、历史记录管理与上下文保持
- 嵌入式工具定义、消息提供者策略与模型兼容性
- 嵌入式运行时配置、性能优化与故障诊断
- Pi 代理开发指南、自定义实现与调试技巧

## 项目结构
Pi 嵌入式运行时位于 src/agents 下，核心入口为 pi-embedded.ts，实际运行逻辑集中在 pi-embedded-runner 子目录；配套的订阅、工具、扩展、系统提示、历史限制、沙箱信息、会话缓存、压缩安全护栏与上下文修剪等模块共同构成完整的嵌入式运行时。

```mermaid
graph TB
A["pi-embedded.ts<br/>导出运行与状态查询接口"] --> B["pi-embedded-runner.ts<br/>再导出运行器子模块"]
B --> C["run.ts<br/>runEmbeddedPiAgent 主入口"]
C --> D["run/attempt.ts<br/>单次尝试与会话初始化"]
C --> E["subscribeEmbeddedPiSession<br/>事件订阅与流式处理"]
C --> F["compact.ts<br/>手动/自动压缩"]
C --> G["model.ts<br/>模型解析与鉴权"]
C --> H["system-prompt.ts<br/>系统提示构建"]
C --> I["tool-split.ts<br/>工具拆分策略"]
C --> J["history.ts<br/>历史限制"]
C --> K["google.ts<br/>Google/Gemini 兼容处理"]
C --> L["sandbox-info.ts<br/>沙箱信息"]
C --> M["session-manager-cache.ts<br/>会话缓存"]
C --> N["extensions.ts<br/>扩展加载"]
C --> O["compaction-safety-timeout.ts<br/>压缩安全超时"]
C --> P["payloads.ts<br/>响应负载构建"]
C --> Q["block-chunker.ts<br/>块级流式分块"]
C --> R["messaging.ts<br/>消息发送追踪"]
C --> S["helpers.ts<br/>错误分类与校验"]
```

图表来源
- [pi-embedded.ts](file://src/agents/pi-embedded.ts#L1-L17)
- [pi-embedded-runner.ts](file://src/agents/pi-embedded-runner.ts#L1-L200)
- [pi-embedded-runner/run.ts](file://src/agents/pi-embedded-runner/run.ts#L1-L200)
- [pi-embedded-runner/run/attempt.ts](file://src/agents/pi-embedded-runner/run/attempt.ts#L1-L200)
- [pi-embedded-runner/compact.ts](file://src/agents/pi-embedded-runner/compact.ts#L1-L200)
- [pi-embedded-runner/model.ts](file://src/agents/pi-embedded-runner/model.ts#L1-L200)
- [pi-embedded-runner/system-prompt.ts](file://src/agents/pi-embedded-runner/system-prompt.ts#L1-L200)
- [pi-embedded-runner/tool-split.ts](file://src/agents/pi-embedded-runner/tool-split.ts#L1-L200)
- [pi-embedded-runner/history.ts](file://src/agents/pi-embedded-runner/history.ts#L1-L200)
- [pi-embedded-runner/google.ts](file://src/agents/pi-embedded-runner/google.ts#L1-L200)
- [pi-embedded-runner/sandbox-info.ts](file://src/agents/pi-embedded-runner/sandbox-info.ts#L1-L200)
- [pi-embedded-runner/session-manager-cache.ts](file://src/agents/pi-embedded-runner/session-manager-cache.ts#L1-L200)
- [pi-embedded-runner/extensions.ts](file://src/agents/pi-embedded-runner/extensions.ts#L1-L200)
- [pi-embedded-runner/compaction-safety-timeout.ts](file://src/agents/pi-embedded-runner/compaction-safety-timeout.ts#L1-L200)
- [pi-embedded-runner/payloads.ts](file://src/agents/pi-embedded-runner/payloads.ts#L1-L200)
- [pi-embedded-block-chunker.ts](file://src/agents/pi-embedded-block-chunker.ts#L1-L200)
- [pi-embedded-messaging.ts](file://src/agents/pi-embedded-messaging.ts#L1-L200)
- [pi-embedded-helpers.ts](file://src/agents/pi-embedded-helpers.ts#L1-L200)

章节来源
- [pi.md](file://docs/pi.md#L42-L133)
- [pi.md(zh-CN)](file://docs/zh-CN/pi.md#L45-L136)

## 核心组件
- 运行器入口与状态查询
  - 导出 runEmbeddedPiAgent、queueEmbeddedPiMessage、waitForEmbeddedPiRunEnd、isEmbeddedPiRunActive、isEmbeddedPiRunStreaming、abortEmbeddedPiRun、compactEmbeddedPiSession、resolveEmbeddedSessionLane 等接口，统一对外暴露嵌入式运行时能力。
- 运行时类型与元数据
  - EmbeddedPiRunMeta/EmbeddedPiRunResult/EmbeddedPiCompactResult 等类型定义运行元信息、运行结果与压缩结果。
- 会话与订阅
  - subscribeEmbeddedPiSession 订阅 AgentSession 事件，驱动流式文本、思考、工具执行、回合与自动压缩等事件的回调处理。
- 工具与系统提示
  - createOpenClawCodingTools 构建工具集；splitSdkTools 将工具全部归入 customTools；system-prompt 构建动态系统提示。
- 历史与上下文
  - history 限制 DM 与群组历史；context-engine 类型定义上下文组装与压缩结果；session-manager-cache 缓存会话以提升性能。
- 扩展与兼容
  - extensions 加载压缩安全护栏与上下文修剪扩展；google 处理 Gemini 转写顺序与工具 schema；compaction-safety-timeout 保护压缩过程。
- 消息与块级流式
  - block-chunker 将流式文本切分为块；payloads 负责从运行结果构建响应负载；messaging 追踪消息发送目标与媒体。

章节来源
- [pi-embedded.ts](file://src/agents/pi-embedded.ts#L1-L17)
- [pi-embedded-runner/types.ts](file://src/agents/pi-embedded-runner/types.ts#L1-L106)
- [pi-embedded-subscribe.ts](file://src/agents/pi-embedded-subscribe.ts#L1-L200)
- [pi-embedded-runner/system-prompt.ts](file://src/agents/pi-embedded-runner/system-prompt.ts#L1-L200)
- [pi-embedded-runner/tool-split.ts](file://src/agents/pi-embedded-runner/tool-split.ts#L1-L200)
- [pi-embedded-runner/history.ts](file://src/agents/pi-embedded-runner/history.ts#L1-L200)
- [pi-embedded-runner/extensions.ts](file://src/agents/pi-embedded-runner/extensions.ts#L1-L200)
- [pi-embedded-runner/google.ts](file://src/agents/pi-embedded-runner/google.ts#L1-L200)
- [pi-embedded-runner/compaction-safety-timeout.ts](file://src/agents/pi-embedded-runner/compaction-safety-timeout.ts#L1-L200)
- [pi-embedded-block-chunker.ts](file://src/agents/pi-embedded-block-chunker.ts#L1-L200)
- [pi-embedded-runner/payloads.ts](file://src/agents/pi-embedded-runner/payloads.ts#L1-L200)
- [pi-embedded-messaging.ts](file://src/agents/pi-embedded-messaging.ts#L1-L200)

## 架构总览
Pi 嵌入式运行时采用“直接 SDK 引入 + 事件驱动”的架构：通过 createAgentSession 创建会话，随后订阅 AgentSession 事件，结合系统提示、工具链、历史限制与扩展，完成一次完整的嵌入式运行周期。运行器还提供队列消息、等待运行结束、主动中断、会话压缩等运行期能力。

```mermaid
sequenceDiagram
participant Caller as "调用方"
participant Runner as "运行器<br/>runEmbeddedPiAgent"
participant Session as "AgentSession"
participant Sub as "订阅器<br/>subscribeEmbeddedPiSession"
participant Tools as "工具集"
participant Ext as "扩展"
participant Store as "会话存储"
Caller->>Runner : "传入参数与回调"
Runner->>Session : "创建会话(createAgentSession)"
Runner->>Sub : "订阅事件(流式文本/思考/工具/回合/压缩)"
Runner->>Session : "prompt(有效提示)"
Session-->>Sub : "事件(message/tool/turn/compaction)"
Sub-->>Caller : "onBlockReply/onPartialReply/..."
Runner->>Tools : "执行工具调用"
Tools-->>Session : "返回工具结果"
Runner->>Ext : "应用扩展(压缩/修剪)"
Runner->>Store : "持久化会话(缓存/修复)"
Runner-->>Caller : "返回运行结果与元数据"
```

图表来源
- [pi-embedded-runner/run.ts](file://src/agents/pi-embedded-runner/run.ts#L1-L200)
- [pi-embedded-subscribe.ts](file://src/agents/pi-embedded-subscribe.ts#L1-L200)
- [pi-embedded-runner/tool-split.ts](file://src/agents/pi-embedded-runner/tool-split.ts#L1-L200)
- [pi-embedded-runner/extensions.ts](file://src/agents/pi-embedded-runner/extensions.ts#L1-L200)
- [pi-embedded-runner/session-manager-cache.ts](file://src/agents/pi-embedded-runner/session-manager-cache.ts#L1-L200)

章节来源
- [pi.md](file://docs/pi.md#L135-L234)
- [pi.md(zh-CN)](file://docs/zh-CN/pi.md#L138-L236)

## 详细组件分析

### 运行器初始化与会话生命周期
- 初始化阶段
  - 解析模型与鉴权、准备沙箱上下文、构建系统提示、加载扩展、预热会话缓存、修复会话文件、应用转录策略与工具允许列表。
- 会话创建
  - 使用 DefaultResourceLoader 注册扩展工厂并 reload；通过 createAgentSession 创建会话，应用系统提示覆盖。
- 生命周期事件
  - 订阅 message/tool/turn/agent/compaction 等事件，驱动流式输出与工具执行。

```mermaid
flowchart TD
Start(["开始"]) --> ResolveModel["解析模型与鉴权"]
ResolveModel --> Sandbox["解析沙箱上下文"]
Sandbox --> SysPrompt["构建系统提示"]
SysPrompt --> Ext["加载扩展工厂并reload"]
Ext --> Session["创建AgentSession"]
Session --> ApplyPrompt["应用系统提示覆盖"]
ApplyPrompt --> WarmCache["预热会话缓存/修复会话"]
WarmCache --> Ready(["就绪"])
Ready --> Prompt["prompt(有效提示)"]
Prompt --> Events["事件驱动(流式/工具/回合/压缩)"]
Events --> End(["结束/返回结果"])
```

图表来源
- [pi-embedded-runner/run/attempt.ts](file://src/agents/pi-embedded-runner/run/attempt.ts#L1-L200)
- [pi-embedded-runner/model.ts](file://src/agents/pi-embedded-runner/model.ts#L1-L200)
- [pi-embedded-runner/system-prompt.ts](file://src/agents/pi-embedded-runner/system-prompt.ts#L1-L200)
- [pi-embedded-runner/extensions.ts](file://src/agents/pi-embedded-runner/extensions.ts#L1-L200)
- [pi-embedded-runner/session-manager-cache.ts](file://src/agents/pi-embedded-runner/session-manager-cache.ts#L1-L200)

章节来源
- [pi-embedded-runner/run/attempt.ts](file://src/agents/pi-embedded-runner/run/attempt.ts#L1-L200)
- [pi-embedded-runner/run.ts](file://src/agents/pi-embedded-runner/run.ts#L1-L200)

### 会话订阅与消息处理
- 订阅器职责
  - 接收 AgentSession 事件，将流式文本与思考内容按块分发给 onBlockReply/onPartialReply；处理工具执行、回合与自动压缩事件。
- 块级流式分块
  - EmbeddedBlockChunker 将连续流式片段聚合成块，剥离思考标签，提取最终内容与回复指令（媒体、语音、回复ID）。
- 消息发送追踪
  - pi-embedded-messaging 记录通过消息工具发送成功的文本、媒体与目标，用于抑制确认文本与统计。

```mermaid
sequenceDiagram
participant Sub as "订阅器"
participant Chunk as "块分块器"
participant Handler as "回调(onBlockReply/onPartialReply)"
participant Msg as "消息追踪"
Sub->>Chunk : "接收流式文本"
Chunk-->>Handler : "块级文本/媒体/指令"
Handler-->>Msg : "记录发送成功项"
Handler-->>Sub : "触发回调"
```

图表来源
- [pi-embedded-subscribe.ts](file://src/agents/pi-embedded-subscribe.ts#L1-L200)
- [pi-embedded-block-chunker.ts](file://src/agents/pi-embedded-block-chunker.ts#L1-L200)
- [pi-embedded-runner/payloads.ts](file://src/agents/pi-embedded-runner/payloads.ts#L1-L200)
- [pi-embedded-messaging.ts](file://src/agents/pi-embedded-messaging.ts#L1-L200)

章节来源
- [pi-embedded-subscribe.ts](file://src/agents/pi-embedded-subscribe.ts#L1-L200)
- [pi-embedded-block-chunker.ts](file://src/agents/pi-embedded-block-chunker.ts#L1-L200)
- [pi-embedded-runner/payloads.ts](file://src/agents/pi-embedded-runner/payloads.ts#L1-L200)
- [pi-embedded-messaging.ts](file://src/agents/pi-embedded-messaging.ts#L1-L200)

### 历史记录管理与上下文保持
- 历史限制
  - 根据会话键与配置决定 DM 与群组的历史轮次限制，减少上下文开销。
- 历史清洗与配对修复
  - 在截断后重新修复 tool_use 与 tool_result 的配对关系，保证上下文一致性。
- 上下文引擎
  - context-engine/types 定义上下文组装、压缩与引导结果的数据结构，支撑运行期上下文度量与报告。

```mermaid
flowchart TD
Load["读取会话消息"] --> Sanitize["历史清洗(Gemini/Anthropic校验)"]
Sanitize --> Truncate["按渠道类型截断历史轮次"]
Truncate --> Repair["修复tool_use/tool_result配对"]
Repair --> Apply["应用到会话消息"]
Apply --> Report["生成上下文度量与报告"]
```

图表来源
- [pi-embedded-runner/history.ts](file://src/agents/pi-embedded-runner/history.ts#L1-L200)
- [pi-embedded-runner/google.ts](file://src/agents/pi-embedded-runner/google.ts#L1-L200)
- [context-engine/types.ts](file://src/context-engine/types.ts#L1-L52)

章节来源
- [pi-embedded-runner/history.ts](file://src/agents/pi-embedded-runner/history.ts#L1-L200)
- [pi-embedded-runner/google.ts](file://src/agents/pi-embedded-runner/google.ts#L1-L200)
- [context-engine/types.ts](file://src/context-engine/types.ts#L1-L52)

### 嵌入式工具定义与消息提供者策略
- 工具拆分策略
  - splitSdkTools 将所有工具放入 customTools，确保 OpenClaw 的策略过滤、沙箱集成与扩展工具集一致。
- 工具定义适配
  - 将 AgentTool 的 execute 签名适配为 ToolDefinition，保证与 pi-coding-agent 的调用约定一致。
- 消息提供者策略
  - 根据通道能力与配置，注入 inlineButtons、反应指导、消息动作提示等，影响系统提示与行为。

```mermaid
classDiagram
class ToolSplit {
+splitSdkTools(options) : {builtInTools, customTools}
}
class Adapter {
+toToolDefinitions(tools) : ToolDefinition[]
}
class ProviderPolicy {
+channelCapabilities
+inlineButtons
+reactionGuidance
+messageToolHints
}
ToolSplit --> Adapter : "转换为ToolDefinition"
ProviderPolicy --> ToolSplit : "影响工具允许列表"
```

图表来源
- [pi-embedded-runner/tool-split.ts](file://src/agents/pi-embedded-runner/tool-split.ts#L1-L200)
- [pi-tool-definition-adapter.ts](file://src/agents/pi-tool-definition-adapter.ts#L1-L200)
- [pi-embedded-runner/system-prompt.ts](file://src/agents/pi-embedded-runner/system-prompt.ts#L1-L200)

章节来源
- [pi-embedded-runner/tool-split.ts](file://src/agents/pi-embedded-runner/tool-split.ts#L1-L200)
- [pi-tool-definition-adapter.ts](file://src/agents/pi-tool-definition-adapter.ts#L1-L200)
- [pi-embedded-runner/system-prompt.ts](file://src/agents/pi-embedded-runner/system-prompt.ts#L1-L200)

### 模型兼容性与提供商特定处理
- 模型解析与鉴权
  - resolveModel 通过 ModelRegistry 与 AuthStorage 获取模型与密钥；针对 GitHub Copilot 等特殊场景进行令牌转换。
- 提供商特定处理
  - Google/Gemini：turn ordering 修复、工具 schema 清理、历史清洗；Anthropic：拒绝文本清理、回合校验；OpenAI：apply_patch 工具与思考级别降级。
- 流式参数与 Ollama
  - extra-params 提供提供商特定流式参数；Ollama 通过自定义流函数注册，确保本地模型兼容。

```mermaid
flowchart TD
Resolve["resolveModel"] --> Auth["鉴权存储(setRuntimeApiKey)"]
Auth --> Provider["提供商特定处理"]
Provider --> Google["Google/Gemini: turn/ordering/schema"]
Provider --> Anthropic["Anthropic: 拒绝/回合校验"]
Provider --> OpenAI["OpenAI: apply_patch/降级"]
Provider --> Ollama["Ollama: 自定义流函数注册"]
```

图表来源
- [pi-embedded-runner/model.ts](file://src/agents/pi-embedded-runner/model.ts#L1-L200)
- [pi-embedded-runner/google.ts](file://src/agents/pi-embedded-runner/google.ts#L1-L200)
- [pi-embedded-runner/extra-params.ts](file://src/agents/pi-embedded-runner/extra-params.ts#L1-L200)

章节来源
- [pi-embedded-runner/model.ts](file://src/agents/pi-embedded-runner/model.ts#L1-L200)
- [pi-embedded-runner/google.ts](file://src/agents/pi-embedded-runner/google.ts#L1-L200)
- [pi-embedded-runner/extra-params.ts](file://src/agents/pi-embedded-runner/extra-params.ts#L1-L200)

### 嵌入式运行时配置与运行期能力
- 运行期状态查询
  - isEmbeddedPiRunActive/isEmbeddedPiRunStreaming 查询运行状态；queueEmbeddedPiMessage 向正在流式的运行追加消息；waitForEmbeddedPiRunEnd 等待运行结束。
- 会话与命令通道
  - resolveEmbeddedSessionLane/全局 lanes 控制并发与优先级，避免死锁。
- 压缩与安全护栏
  - compactEmbeddedPiSessionDirect 执行手动/自动压缩；compaction-safety-timeout 保护压缩过程；compaction-safeguard 与 context-pruning 扩展提供额外保障。

```mermaid
sequenceDiagram
participant API as "外部API"
participant Runs as "运行状态管理"
participant Lane as "命令通道"
participant Comp as "压缩"
API->>Runs : "queueEmbeddedPiMessage"
Runs-->>API : "是否入队成功"
API->>Lane : "resolveEmbeddedSessionLane"
Lane-->>API : "分配会话/全局通道"
API->>Comp : "compactEmbeddedPiSession"
Comp-->>API : "压缩结果与原因"
```

图表来源
- [pi-embedded-runner/runs.ts](file://src/agents/pi-embedded-runner/runs.ts#L1-L103)
- [pi-embedded-runner/lanes.ts](file://src/agents/pi-embedded-runner/lanes.ts#L1-L200)
- [pi-embedded-runner/compact.ts](file://src/agents/pi-embedded-runner/compact.ts#L1-L200)
- [pi-extensions/compaction-safeguard.ts](file://src/agents/pi-extensions/compaction-safeguard.ts#L1-L200)
- [pi-extensions/context-pruning.ts](file://src/agents/pi-extensions/context-pruning.ts#L1-L200)

章节来源
- [pi-embedded-runner/runs.ts](file://src/agents/pi-embedded-runner/runs.ts#L1-L103)
- [pi-embedded-runner/lanes.ts](file://src/agents/pi-embedded-runner/lanes.ts#L1-L200)
- [pi-embedded-runner/compact.ts](file://src/agents/pi-embedded-runner/compact.ts#L1-L200)

### 助手身份、历史与上下文保持
- 助手身份
  - UI 层提供默认名称与头像，normalizeAssistantIdentity 统一输入，确保跨渠道一致性。
- 历史与上下文
  - 通过历史限制、转录策略与上下文引擎，维持合理的上下文窗口与历史长度，避免溢出。

章节来源
- [assistant-identity.ts](file://ui/src/ui/assistant-identity.ts#L1-L23)
- [pi-embedded-runner/history.ts](file://src/agents/pi-embedded-runner/history.ts#L1-L200)
- [context-engine/types.ts](file://src/context-engine/types.ts#L1-L52)

### 节点订阅与网关集成
- 节点订阅管理
  - server-node-subscriptions 提供节点到会话的订阅映射，支持向指定会话广播事件；gateway-misc.test 展示事件路由与取消订阅行为。
- 会话事件分发
  - 通过 sendToSession/sendToAllSubscribed 将运行期事件推送到已订阅节点，便于网关侧统一消费。

```mermaid
sequenceDiagram
participant Manager as "节点订阅管理器"
participant NodeA as "节点A"
participant NodeB as "节点B"
Manager->>NodeA : "订阅会话(main)"
Manager->>NodeB : "订阅会话(main)"
Manager->>Manager : "sendToSession('main', 'chat', payload)"
Manager-->>NodeA : "事件(chat)"
Manager-->>NodeB : "事件(chat)"
Manager->>NodeA : "unsubscribeAll(nodeA)"
Manager->>Manager : "sendToSession('main','tick',...)"
Manager-->>NodeB : "事件(tick)"
```

图表来源
- [gateway/server-node-subscriptions.ts](file://src/gateway/server-node-subscriptions.ts#L84-L133)
- [gateway/gateway-misc.test.ts](file://src/gateway/gateway-misc.test.ts#L277-L311)

章节来源
- [gateway/server-node-subscriptions.ts](file://src/gateway/server-node-subscriptions.ts#L84-L133)
- [gateway/gateway-misc.test.ts](file://src/gateway/gateway-misc.test.ts#L277-L311)

### 开发指南、自定义实现与调试技巧
- 开发指南
  - 使用 runEmbeddedPiAgent 作为统一入口；通过 onBlockReply/onPartialReply 获取流式输出；必要时使用 queueEmbeddedPiMessage 追加用户消息。
- 自定义实现
  - 工具：通过 createOpenClawCodingTools 注入自定义工具；使用 tool-split 与 policy 控制可用工具集合。
  - 提示：通过 system-prompt 构建动态系统提示，注入渠道能力、反应指导、消息动作提示与沙箱信息。
  - 扩展：通过 extensions 加载压缩安全护栏与上下文修剪扩展，增强稳定性与性能。
- 调试技巧
  - 启用日志与诊断：logger 提供子系统日志；compaction-diag 输出压缩前后的消息统计与贡献者分析。
  - 错误分类：helpers 提供上下文溢出、压缩失败、鉴权失败、限流等错误分类，辅助快速定位问题。
  - 等待运行结束：waitForEmbeddedPiRunEnd 提供超时控制，避免阻塞。

章节来源
- [pi.md](file://docs/pi.md#L135-L234)
- [pi-embedded-runner/logger.ts](file://src/agents/pi-embedded-runner/logger.ts#L1-L200)
- [pi-embedded-runner/utils.ts](file://src/agents/pi-embedded-runner/utils.ts#L1-L200)
- [pi-embedded-runner/runs.ts](file://src/agents/pi-embedded-runner/runs.ts#L71-L103)

## 依赖关系分析
Pi 嵌入式运行时依赖 pi-* 生态包（pi-agent-core、pi-ai、pi-coding-agent、pi-tui），并通过 OpenClaw 的工具、系统提示、历史限制、扩展与会话管理形成闭环。

```mermaid
graph TB
OpenClaw["OpenClaw 运行时"] --> PiCore["@mariozechner/pi-agent-core"]
OpenClaw --> PiAI["@mariozechner/pi-ai"]
OpenClaw --> PiCoding["@mariozechner/pi-coding-agent"]
OpenClaw --> PiTUI["@mariozechner/pi-tui"]
OpenClaw --> Tools["OpenClaw 工具集"]
OpenClaw --> Prompt["系统提示构建"]
OpenClaw --> History["历史限制/清洗"]
OpenClaw --> Ext["Pi 扩展(压缩/修剪)"]
OpenClaw --> Session["会话缓存/修复"]
```

图表来源
- [pi.md](file://docs/pi.md#L24-L41)
- [pi.md(zh-CN)](file://docs/zh-CN/pi.md#L27-L44)

章节来源
- [pi.md](file://docs/pi.md#L24-L41)
- [pi.md(zh-CN)](file://docs/zh-CN/pi.md#L27-L44)

## 性能考量
- 会话缓存与预热
  - session-manager-cache 预热会话文件，减少重复解析成本；session-manager-init 确保会话头存在。
- 历史限制与上下文修剪
  - history 限制 DM 与群组历史轮次；context-pruning 基于缓存 TTL 实现上下文修剪，降低上下文窗口压力。
- 压缩安全护栏
  - compaction-safety-timeout 限制压缩耗时；compaction-safeguard 与 context-pruning 扩展在压缩过程中提供额外保护。
- 工具与沙箱
  - splitSdkTools 将工具全部进入 customTools，便于统一策略与沙箱控制，减少不必要的内置工具开销。

章节来源
- [pi-embedded-runner/session-manager-cache.ts](file://src/agents/pi-embedded-runner/session-manager-cache.ts#L1-L200)
- [pi-embedded-runner/history.ts](file://src/agents/pi-embedded-runner/history.ts#L1-L200)
- [pi-extensions/context-pruning.ts](file://src/agents/pi-extensions/context-pruning.ts#L1-L200)
- [pi-embedded-runner/compaction-safety-timeout.ts](file://src/agents/pi-embedded-runner/compaction-safety-timeout.ts#L1-L200)
- [pi-embedded-runner/tool-split.ts](file://src/agents/pi-embedded-runner/tool-split.ts#L1-L200)

## 故障排查指南
- 常见错误分类
  - 上下文溢出、压缩失败、鉴权失败、限流、超时、4xx/5xx 提供商错误等；helpers 提供分类与降级策略。
- 错误降级与回退
  - 思考级别降级、提供商特定降级（如 OpenAI 思考级别降级）、FailoverError 触发模型回退。
- 诊断与日志
  - logger 提供详细日志；compaction-diag 输出压缩前后统计；waitForEmbeddedPiRunEnd 提供超时控制与告警。
- 会话与消息
  - session-manager-cache 与 session-manager-init 保证会话文件一致性；messaging 追踪消息发送，辅助定位发送失败问题。

章节来源
- [pi-embedded-runner/abort.ts](file://src/agents/pi-embedded-runner/abort.ts#L1-L200)
- [pi-embedded-runner/utils.ts](file://src/agents/pi-embedded-runner/utils.ts#L1-L200)
- [pi-embedded-runner/logger.ts](file://src/agents/pi-embedded-runner/logger.ts#L1-L200)
- [pi-embedded-runner/runs.ts](file://src/agents/pi-embedded-runner/runs.ts#L71-L103)
- [pi-embedded-messaging.ts](file://src/agents/pi-embedded-messaging.ts#L1-L200)

## 结论
Pi 嵌入式运行时通过直接引入 pi SDK 的 AgentSession，实现了对会话生命周期、事件处理、工具注入、系统提示定制、历史限制与扩展加载的全栈掌控。配合队列消息、等待结束、主动中断与压缩能力，为嵌入式场景提供了稳定、可控且高性能的运行时。开发者可基于统一入口与丰富的工具链、系统提示与扩展体系，快速实现定制化智能体功能，并通过完善的日志与诊断机制高效定位与解决问题。

## 附录
- 平台部署参考
  - Raspberry Pi 平台部署与相关指南可参考平台文档。
- 扩展 API
  - extensionAPI.d.ts 提供扩展运行时的 runEmbeddedPiAgent 能力声明，便于插件与扩展集成。

章节来源
- [raspberry-pi.md](file://docs/platforms/raspberry-pi.md#L403-L410)
- [types/extension-api.d.ts](file://src/types/extension-api.d.ts#L1-L3)