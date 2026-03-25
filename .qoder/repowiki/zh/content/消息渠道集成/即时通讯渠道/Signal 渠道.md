# Signal 渠道

<cite>
**本文引用的文件**
- [docs/channels/signal.md](file://docs/channels/signal.md)
- [extensions/signal/index.ts](file://extensions/signal/index.ts)
- [extensions/signal/src/channel.ts](file://extensions/signal/src/channel.ts)
- [extensions/signal/src/runtime.ts](file://extensions/signal/src/runtime.ts)
- [src/signal/client.ts](file://src/signal/client.ts)
- [src/signal/send.ts](file://src/signal/send.ts)
- [src/signal/monitor.ts](file://src/signal/monitor.ts)
- [src/signal/format.ts](file://src/signal/format.ts)
- [src/signal/accounts.ts](file://src/signal/accounts.ts)
- [src/signal/daemon.ts](file://src/signal/daemon.ts)
- [src/signal/identity.ts](file://src/signal/identity.ts)
- [src/signal/send-reactions.ts](file://src/signal/send-reactions.ts)
- [src/signal/sse-reconnect.ts](file://src/signal/sse-reconnect.ts)
- [src/signal/rpc-context.ts](file://src/signal/rpc-context.ts)
- [src/signal/monitor/event-handler.ts](file://src/signal/monitor/event-handler.ts)
- [src/signal/monitor/access-policy.ts](file://src/signal/monitor/access-policy.ts)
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
本文件系统性阐述 Signal 渠道在 OpenClaw 中的实现与使用，覆盖以下方面：
- 通过 signal-cli 的 JSON-RPC + SSE 集成方式，实现端到端加密、认证流程与消息收发。
- 详细说明 Signal 特有的隐私保护（号码模型、配对机制）、临时设备注册与消息加解密流程。
- 提供安装配置、API 限制、安全注意事项、消息格式处理与错误处理策略。
- 总结最佳实践：加密聊天、临时会话与隐私设置。

## 项目结构
Signal 渠道由“扩展层”和“核心实现层”组成：
- 扩展层负责插件注册、运行时注入、通道适配与配置访问器。
- 核心实现层负责与 signal-cli 通信（RPC/SSE）、事件处理、消息发送、格式化、反应（reactions）等。

```mermaid
graph TB
subgraph "扩展层"
EXT_INDEX["extensions/signal/index.ts"]
EXT_CHANNEL["extensions/signal/src/channel.ts"]
EXT_RUNTIME["extensions/signal/src/runtime.ts"]
end
subgraph "核心实现层"
CORE_CLIENT["src/signal/client.ts"]
CORE_SEND["src/signal/send.ts"]
CORE_MONITOR["src/signal/monitor.ts"]
CORE_FORMAT["src/signal/format.ts"]
CORE_ACCOUNTS["src/signal/accounts.ts"]
CORE_DAEMON["src/signal/daemon.ts"]
CORE_IDENTITY["src/signal/identity.ts"]
CORE_REACTIONS["src/signal/send-reactions.ts"]
CORE_SSE["src/signal/sse-reconnect.ts"]
CORE_RPCCTX["src/signal/rpc-context.ts"]
CORE_EH["src/signal/monitor/event-handler.ts"]
CORE_ACCESS["src/signal/monitor/access-policy.ts"]
end
EXT_INDEX --> EXT_CHANNEL
EXT_CHANNEL --> EXT_RUNTIME
EXT_CHANNEL --> CORE_MONITOR
EXT_CHANNEL --> CORE_SEND
EXT_CHANNEL --> CORE_ACCOUNTS
EXT_CHANNEL --> CORE_IDENTITY
EXT_CHANNEL --> CORE_FORMAT
EXT_CHANNEL --> CORE_REACTIONS
EXT_CHANNEL --> CORE_SSE
EXT_CHANNEL --> CORE_CLIENT
EXT_CHANNEL --> CORE_RPCCTX
CORE_MONITOR --> CORE_EH
CORE_MONITOR --> CORE_ACCESS
CORE_MONITOR --> CORE_DAEMON
CORE_MONITOR --> CORE_CLIENT
CORE_SEND --> CORE_CLIENT
CORE_REACTIONS --> CORE_CLIENT
CORE_EH --> CORE_IDENTITY
CORE_EH --> CORE_SEND
CORE_EH --> CORE_ACCESS
```

图表来源
- [extensions/signal/index.ts](file://extensions/signal/index.ts#L1-L17)
- [extensions/signal/src/channel.ts](file://extensions/signal/src/channel.ts#L1-L324)
- [extensions/signal/src/runtime.ts](file://extensions/signal/src/runtime.ts#L1-L7)
- [src/signal/monitor.ts](file://src/signal/monitor.ts#L1-L478)
- [src/signal/client.ts](file://src/signal/client.ts#L1-L216)
- [src/signal/send.ts](file://src/signal/send.ts#L1-L250)
- [src/signal/format.ts](file://src/signal/format.ts#L1-L398)
- [src/signal/accounts.ts](file://src/signal/accounts.ts#L1-L70)
- [src/signal/daemon.ts](file://src/signal/daemon.ts#L1-L148)
- [src/signal/identity.ts](file://src/signal/identity.ts#L1-L140)
- [src/signal/send-reactions.ts](file://src/signal/send-reactions.ts#L1-L191)
- [src/signal/sse-reconnect.ts](file://src/signal/sse-reconnect.ts#L1-L81)
- [src/signal/rpc-context.ts](file://src/signal/rpc-context.ts#L1-L25)
- [src/signal/monitor/event-handler.ts](file://src/signal/monitor/event-handler.ts#L1-L200)
- [src/signal/monitor/access-policy.ts](file://src/signal/monitor/access-policy.ts#L44-L87)

章节来源
- [extensions/signal/index.ts](file://extensions/signal/index.ts#L1-L17)
- [extensions/signal/src/channel.ts](file://extensions/signal/src/channel.ts#L1-L324)
- [src/signal/monitor.ts](file://src/signal/monitor.ts#L1-L478)

## 核心组件
- 插件入口与运行时注入：扩展插件注册 Signal 渠道，并通过运行时存储注入底层能力（发送、探测、监控等）。
- 账号解析与配置访问：统一解析账户、合并默认与账户级配置，生成可访问的 baseUrl、账号等。
- RPC 客户端：封装 signal-cli 的 JSON-RPC 接口与 SSE 事件流。
- 消息发送：支持文本、Markdown 格式化、附件、分片、反应（reactions）等。
- 事件监控：启动/管理 signal-cli 守护进程，通过 SSE 订阅事件，解析入站消息并路由到回复管线。
- 格式化：将 Markdown 转换为 Signal 支持的样式范围（粗体、斜体、删除线、等宽、剧透），并按长度或段落切分。
- 身份与权限：解析发送者（手机号/UUID）、允许列表、群组访问策略与配对流程。
- 反应（reactions）：通过 JSON-RPC 发送/移除表情反应，支持个人与群组场景。

章节来源
- [extensions/signal/src/runtime.ts](file://extensions/signal/src/runtime.ts#L1-L7)
- [src/signal/accounts.ts](file://src/signal/accounts.ts#L1-L70)
- [src/signal/client.ts](file://src/signal/client.ts#L1-L216)
- [src/signal/send.ts](file://src/signal/send.ts#L1-L250)
- [src/signal/monitor.ts](file://src/signal/monitor.ts#L1-L478)
- [src/signal/format.ts](file://src/signal/format.ts#L1-L398)
- [src/signal/identity.ts](file://src/signal/identity.ts#L1-L140)
- [src/signal/send-reactions.ts](file://src/signal/send-reactions.ts#L1-L191)

## 架构总览
Signal 渠道采用“外部 CLI + JSON-RPC + SSE”的架构：
- OpenClaw 通过 JSON-RPC 调用 signal-cli 的 send/sendReaction/sendReceipt 等方法。
- 通过 SSE 订阅 signal-cli 的事件流，解析入站消息并进入自动回复管线。
- 可选地由 OpenClaw 启动 signal-cli 守护进程，或连接已存在的守护进程（httpUrl）。

```mermaid
sequenceDiagram
participant OC as "OpenClaw"
participant MON as "monitorSignalProvider"
participant DA as "signal-cli 守护进程"
participant RPC as "JSON-RPC"
participant SSE as "SSE 事件流"
OC->>MON : 启动账户监控
MON->>DA : 启动/检查守护进程
MON->>SSE : GET /api/v1/events
SSE-->>MON : 事件数据
MON->>OC : 解析入站消息并触发回复
OC->>RPC : POST /api/v1/rpc (send/sendReaction/sendReceipt)
RPC-->>OC : 返回结果
DA-->>SSE : 推送事件
```

图表来源
- [src/signal/monitor.ts](file://src/signal/monitor.ts#L327-L478)
- [src/signal/client.ts](file://src/signal/client.ts#L134-L216)
- [src/signal/send.ts](file://src/signal/send.ts#L99-L193)
- [src/signal/send-reactions.ts](file://src/signal/send-reactions.ts#L143-L162)

## 详细组件分析

### 组件一：插件注册与通道适配
- 注册阶段：扩展插件导入运行时并调用 registerChannel，暴露 Signal 渠道能力。
- 通道适配：定义 capabilities、消息动作、配对流程、消息目标规范化、分片策略、状态探测等。
- 配置访问器：支持 per-account 配置、默认账号、允许列表格式化、默认发送目标等。

```mermaid
classDiagram
class SignalPlugin {
+id : string
+meta
+onboarding
+pairing
+capabilities
+actions
+streaming
+reload
+configSchema
+config
+security
+messaging
+setup
+outbound
+status
+gateway
}
class RuntimeStore {
+setRuntime()
+getRuntime()
}
SignalPlugin --> RuntimeStore : "注入运行时"
```

图表来源
- [extensions/signal/src/channel.ts](file://extensions/signal/src/channel.ts#L105-L324)
- [extensions/signal/src/runtime.ts](file://extensions/signal/src/runtime.ts#L4-L7)

章节来源
- [extensions/signal/index.ts](file://extensions/signal/index.ts#L1-L17)
- [extensions/signal/src/channel.ts](file://extensions/signal/src/channel.ts#L1-L324)
- [extensions/signal/src/runtime.ts](file://extensions/signal/src/runtime.ts#L1-L7)

### 组件二：RPC 客户端与 SSE 事件流
- JSON-RPC 请求：封装请求体、超时、错误解析与返回值校验。
- SSE 流：解析事件字段（event、data、id），按行缓冲与刷新事件。
- 重连策略：指数退避 + 抖动，支持中断信号。

```mermaid
flowchart TD
Start(["开始"]) --> BuildReq["构建 JSON-RPC 请求"]
BuildReq --> Fetch["POST /api/v1/rpc"]
Fetch --> Resp{"响应有效?"}
Resp --> |是| Parse["解析 JSON 响应"]
Resp --> |否| Err["抛出 RPC 错误"]
Parse --> Done(["结束"])
subgraph "SSE"
S1["GET /api/v1/events"] --> S2["读取流"]
S2 --> S3["按行解析字段"]
S3 --> S4["flushEvent() 分发事件"]
end
```

图表来源
- [src/signal/client.ts](file://src/signal/client.ts#L70-L132)
- [src/signal/client.ts](file://src/signal/client.ts#L134-L216)
- [src/signal/sse-reconnect.ts](file://src/signal/sse-reconnect.ts#L23-L81)

章节来源
- [src/signal/client.ts](file://src/signal/client.ts#L1-L216)
- [src/signal/sse-reconnect.ts](file://src/signal/sse-reconnect.ts#L1-L81)

### 组件三：消息发送与格式化
- 目标解析：支持 recipient/group/username 三种目标类型；支持 signal:group:、username: 前缀。
- 文本与 Markdown：将 Markdown 转换为 Signal 支持的样式范围；支持表格模式、链接展开与去冗余。
- 附件：根据最大字节限制解析本地路径，避免空正文发送。
- 分片：按长度或段落（newline）模式切分，保留样式边界。
- 反应：通过 JSON-RPC 发送/移除表情反应，支持群组场景的目标作者参数。

```mermaid
sequenceDiagram
participant P as "插件 outbound"
participant S as "sendMessageSignal"
participant F as "markdownToSignalText"
participant C as "signalRpcRequest"
P->>S : to, text, mediaUrl, accountId
S->>F : Markdown 转换 + 样式范围
F-->>S : 文本 + 样式数组
S->>C : send(message, attachments, target)
C-->>S : {timestamp}
S-->>P : {messageId, timestamp}
```

图表来源
- [src/signal/send.ts](file://src/signal/send.ts#L99-L193)
- [src/signal/format.ts](file://src/signal/format.ts#L234-L246)
- [src/signal/format.ts](file://src/signal/format.ts#L371-L397)

章节来源
- [src/signal/send.ts](file://src/signal/send.ts#L1-L250)
- [src/signal/format.ts](file://src/signal/format.ts#L1-L398)
- [src/signal/send-reactions.ts](file://src/signal/send-reactions.ts#L1-L191)

### 组件四：事件监控与入站处理
- 守护进程生命周期：可选自动启动（spawn）、等待就绪、监听退出、停止。
- SSE 循环：断线重连、事件分发至处理器。
- 入站处理：解析发送者（手机号/UUID）、群组/私聊、媒体下载、历史上下文拼接、命令检测、提及过滤、会话记录、打字指示与回执转发。
- 访问控制：基于 DM 策略（配对/白名单/开放/禁用）与群组策略进行放行判定。

```mermaid
flowchart TD
MStart["monitorSignalProvider 启动"] --> AutoStart{"autoStart ?"}
AutoStart --> |是| Spawn["spawnSignalDaemon"]
AutoStart --> |否| Ready["使用 httpUrl"]
Spawn --> WaitReady["waitForTransportReady"]
WaitReady --> SSE["runSignalSseLoop"]
Ready --> SSE
SSE --> EH["createSignalEventHandler"]
EH --> Policy{"DM/群组策略允许?"}
Policy --> |否| Drop["丢弃/配对挑战"]
Policy --> |是| Dispatch["进入回复管线"]
```

图表来源
- [src/signal/monitor.ts](file://src/signal/monitor.ts#L327-L478)
- [src/signal/daemon.ts](file://src/signal/daemon.ts#L91-L148)
- [src/signal/sse-reconnect.ts](file://src/signal/sse-reconnect.ts#L23-L81)
- [src/signal/monitor/event-handler.ts](file://src/signal/monitor/event-handler.ts#L79-L200)
- [src/signal/monitor/access-policy.ts](file://src/signal/monitor/access-policy.ts#L44-L87)

章节来源
- [src/signal/monitor.ts](file://src/signal/monitor.ts#L1-L478)
- [src/signal/daemon.ts](file://src/signal/daemon.ts#L1-L148)
- [src/signal/monitor/event-handler.ts](file://src/signal/monitor/event-handler.ts#L1-L200)
- [src/signal/monitor/access-policy.ts](file://src/signal/monitor/access-policy.ts#L44-L87)

### 组件五：身份与权限模型
- 发送者解析：优先手机号（E.164），其次 UUID；支持前缀去除与显示格式化。
- 允许列表：支持通配符“*”、手机号（E.164）、UUID；支持“signal:”前缀。
- 群组访问：结合组策略与允许列表评估是否允许触发。

```mermaid
classDiagram
class SignalSender {
+kind : "phone"|"uuid"
+raw : string
+e164? : string
}
class AllowEntry {
+kind : "any"|"phone"|"uuid"
+e164? : string
+raw? : string
}
SignalSender --> AllowEntry : "匹配允许列表"
```

图表来源
- [src/signal/identity.ts](file://src/signal/identity.ts#L4-L71)
- [src/signal/identity.ts](file://src/signal/identity.ts#L73-L140)

章节来源
- [src/signal/identity.ts](file://src/signal/identity.ts#L1-L140)

### 组件六：配对与临时会话
- 配对通知：在批准后向发送方发送“已批准”消息。
- DM 策略：默认“配对”，未知发送者需经配对挑战；支持白名单/开放/禁用。
- 临时会话：通过配对请求与回复建立信任，配对码过期时间受上游策略影响。

章节来源
- [extensions/signal/src/channel.ts](file://extensions/signal/src/channel.ts#L111-L117)
- [src/signal/monitor/access-policy.ts](file://src/signal/monitor/access-policy.ts#L44-L87)
- [docs/channels/signal.md](file://docs/channels/signal.md#L182-L192)

## 依赖关系分析
- 插件层依赖核心实现层提供的 RPC、SSE、发送、格式化、身份与监控能力。
- 核心实现层内部模块耦合度低，职责清晰：客户端负责网络，监控负责生命周期与事件循环，发送负责消息与反应，格式化负责文本样式与切分。
- 外部依赖：signal-cli（JSON-RPC + SSE），Node child_process（守护进程管理）。

```mermaid
graph LR
EXT["扩展层"] --> CORE["核心实现层"]
CORE --> CLIENT["client.ts"]
CORE --> SEND["send.ts"]
CORE --> FORMAT["format.ts"]
CORE --> MON["monitor.ts"]
CORE --> DAEMON["daemon.ts"]
CORE --> ID["identity.ts"]
CORE --> REACTION["send-reactions.ts"]
CORE --> SSE["sse-reconnect.ts"]
CORE --> RPCCTX["rpc-context.ts"]
CORE --> EH["monitor/event-handler.ts"]
CORE --> ACCESS["monitor/access-policy.ts"]
```

图表来源
- [extensions/signal/src/channel.ts](file://extensions/signal/src/channel.ts#L1-L324)
- [src/signal/*.ts](file://src/signal/client.ts#L1-L216)

章节来源
- [extensions/signal/src/channel.ts](file://extensions/signal/src/channel.ts#L1-L324)
- [src/signal/*.ts](file://src/signal/client.ts#L1-L216)

## 性能考量
- 分片策略：默认文本长度上限与段落切分，减少单次发送体积，提升稳定性。
- SSE 断线重连：指数退避与抖动，避免风暴重试。
- 媒体限制：默认 8MB，可按账户覆盖；过大附件直接报错，避免内存压力。
- 打字指示与回执：按需启用，避免不必要的 RPC 调用。

## 故障排查指南
- 基础检查：状态、网关状态、日志、诊断、通道探测。
- 常见问题：
  - 守护进程可达但无回复：检查 account/httpUrl、接收模式。
  - DM 被忽略：发送者待配对或不在允许列表。
  - 群组消息被忽略：群组策略或允许列表限制。
  - 配置校验失败：执行诊断修复。
- 进阶检查：列出配对请求、查找守护进程、查看日志。

章节来源
- [docs/channels/signal.md](file://docs/channels/signal.md#L251-L286)

## 结论
Signal 渠道通过 signal-cli 的 JSON-RPC 与 SSE 实现了与 Signal 生态的深度集成，具备完善的配对、权限控制、消息格式化与反应支持。其设计强调安全性（号码模型、配对策略）与可维护性（模块化、重连策略、错误处理）。建议在生产环境使用独立机器人号码、严格允许列表与配对策略，并合理配置分片与媒体上限以平衡体验与资源消耗。

## 附录

### 安装与配置要点
- 使用独立 Signal 号作为机器人号码，推荐通过“链接现有账号（二维码）”或“短信注册”两种路径之一完成初始化。
- 选择自动启动（autoStart）或外部守护进程（httpUrl），并设置合适的 startupTimeoutMs。
- 默认 DM 策略为“配对”，建议保持该策略以降低未授权访问风险。
- 媒体大小限制默认 8MB，可通过 per-account 配置覆盖。

章节来源
- [docs/channels/signal.md](file://docs/channels/signal.md#L13-L16)
- [docs/channels/signal.md](file://docs/channels/signal.md#L20-L44)
- [docs/channels/signal.md](file://docs/channels/signal.md#L104-L158)
- [docs/channels/signal.md](file://docs/channels/signal.md#L165-L181)
- [docs/channels/signal.md](file://docs/channels/signal.md#L182-L220)
- [docs/channels/signal.md](file://docs/channels/signal.md#L294-L326)

### API 限制与安全考虑
- 仅在需要时启用短信验证；丢失号码可能导致重新注册复杂化。
- 建议备份 signal-cli 账号状态目录，迁移或重建服务器前务必备份。
- 保持 dmPolicy 为“配对”，除非明确需要更宽松的访问策略。
- 群组策略建议使用“允许列表”，避免不受控触发。

章节来源
- [docs/channels/signal.md](file://docs/channels/signal.md#L287-L293)
- [docs/channels/signal.md](file://docs/channels/signal.md#L182-L199)

### 消息格式处理与错误处理策略
- 文本格式：Markdown 转换为 Signal 支持的样式范围，自动处理链接与表格模式。
- 分片：按长度或段落切分，保留样式边界；超出长度的链接展开后仍可能二次切分。
- 错误处理：RPC 错误、SSE 异常、守护进程退出均纳入统一错误路径，支持重连与日志记录。

章节来源
- [src/signal/format.ts](file://src/signal/format.ts#L234-L246)
- [src/signal/format.ts](file://src/signal/format.ts#L371-L397)
- [src/signal/client.ts](file://src/signal/client.ts#L50-L107)
- [src/signal/sse-reconnect.ts](file://src/signal/sse-reconnect.ts#L62-L78)

### Signal 特有功能与最佳实践
- 加密聊天：通过 signal-cli 与 Signal 服务端通信，遵循 Signal 协议；OpenClaw 不直接参与端到端加密密钥管理。
- 临时会话：利用配对流程建立信任，配对码过期后需重新发起。
- 隐私设置：最小权限原则，严格允许列表与群组策略；谨慎开启“开放”策略。

章节来源
- [docs/channels/signal.md](file://docs/channels/signal.md#L182-L192)
- [src/signal/monitor/access-policy.ts](file://src/signal/monitor/access-policy.ts#L44-L87)