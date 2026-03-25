# 工具函数与助手 API

<cite>
**本文引用的文件**
- [src/plugin-sdk/file-lock.ts](file://src/plugin-sdk/file-lock.ts)
- [src/plugin-sdk/keyed-async-queue.ts](file://src/plugin-sdk/keyed-async-queue.ts)
- [src/plugin-sdk/runtime-store.ts](file://src/plugin-sdk/runtime-store.ts)
- [src/plugin-sdk/oauth-utils.ts](file://src/plugin-sdk/oauth-utils.ts)
- [src/plugin-sdk/provider-auth-result.ts](file://src/plugin-sdk/provider-auth-result.ts)
- [src/plugin-sdk/webhook-targets.ts](file://src/plugin-sdk/webhook-targets.ts)
- [src/plugin-sdk/webhook-request-guards.ts](file://src/plugin-sdk/webhook-request-guards.ts)
- [src/plugin-sdk/webhook-memory-guards.ts](file://src/plugin-sdk/webhook-memory-guards.ts)
- [src/plugin-sdk/json-store.ts](file://src/plugin-sdk/json-store.ts)
- [src/plugin-sdk/windows-spawn.ts](file://src/plugin-sdk/windows-spawn.ts)
- [src/plugin-sdk/run-command.ts](file://src/plugin-sdk/run-command.ts)
- [src/plugin-sdk/temp-path.ts](file://src/plugin-sdk/temp-path.ts)
- [src/plugin-sdk/text-chunking.ts](file://src/plugin-sdk/text-chunking.ts)
- [src/plugin-sdk/boolean-param.ts](file://src/plugin-sdk/boolean-param.ts)
- [src/plugin-sdk/request-url.ts](file://src/plugin-sdk/request-url.ts)
- [src/plugin-sdk/channel-config-helpers.ts](file://src/plugin-sdk/channel-config-helpers.ts)
- [src/plugin-sdk/status-helpers.ts](file://src/plugin-sdk/status-helpers.ts)
- [src/plugin-sdk/inbound-envelope.ts](file://src/plugin-sdk/inbound-envelope.ts)
- [src/plugin-sdk/inbound-reply-dispatch.ts](file://src/plugin-sdk/inbound-reply-dispatch.ts)
- [src/plugin-sdk/outbound-media.ts](file://src/plugin-sdk/outbound-media.ts)
- [src/plugin-sdk/reply-payload.ts](file://src/plugin-sdk/reply-payload.ts)
- [src/plugin-sdk/tool-send.ts](file://src/plugin-sdk/tool-send.ts)
- [src/plugin-sdk/fetch-auth.ts](file://src/plugin-sdk/fetch-auth.ts)
- [src/plugin-sdk/ssrf-policy.ts](file://src/plugin-sdk/ssrf-policy.ts)
- [src/plugin-sdk/persistent-dedupe.ts](file://src/plugin-sdk/persistent-dedupe.ts)
- [src/plugin-sdk/index.ts](file://src/plugin-sdk/index.ts)
- [src/utils.ts](file://src/utils.ts)
- [src/utils/queue-helpers.ts](file://src/utils/queue-helpers.ts)
- [src/agents/auth-profiles/store.ts](file://src/agents/auth-profiles/store.ts)
- [src/agents/auth-profiles/oauth.ts](file://src/agents/auth-profiles/oauth.ts)
- [extensions/google-gemini-cli-auth/oauth.ts](file://extensions/google-gemini-cli-auth/oauth.ts)
- [extensions/minimax-portal-auth/oauth.ts](file://extensions/minimax-portal-auth/oauth.ts)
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
本文件系统性梳理 OpenClaw 插件 SDK 中的工具函数与助手 API，覆盖文件锁管理、异步队列处理、运行时存储、OAuth 工具、Webhook 安全与限流、持久化去重、命令执行与临时路径、文本分片等常用能力。目标是帮助插件开发者快速理解各工具函数的用途、参数、返回值、使用场景与最佳实践，并提供错误处理与性能优化建议。

## 项目结构
- 插件 SDK 入口导出位于 src/plugin-sdk/index.ts，统一对外暴露各类工具与类型。
- 关键子模块：
  - 文件锁：src/plugin-sdk/file-lock.ts
  - 异步队列：src/plugin-sdk/keyed-async-queue.ts
  - 运行时存储：src/plugin-sdk/runtime-store.ts
  - OAuth 工具：src/plugin-sdk/oauth-utils.ts、src/plugin-sdk/provider-auth-result.ts
  - Webhook：src/plugin-sdk/webhook-targets.ts、src/plugin-sdk/webhook-request-guards.ts、src/plugin-sdk/webhook-memory-guards.ts
  - JSON 存储：src/plugin-sdk/json-store.ts
  - 命令执行与临时路径：src/plugin-sdk/run-command.ts、src/plugin-sdk/temp-path.ts
  - 文本分片：src/plugin-sdk/text-chunking.ts
  - 参数解析：src/plugin-sdk/boolean-param.ts
  - 请求 URL 解析：src/plugin-sdk/request-url.ts
  - 配置辅助：src/plugin-sdk/channel-config-helpers.ts
  - 状态构建：src/plugin-sdk/status-helpers.ts
  - 入站信封与派发：src/plugin-sdk/inbound-envelope.ts、src/plugin-sdk/inbound-reply-dispatch.ts
  - 出站媒体与负载：src/plugin-sdk/outbound-media.ts、src/plugin-sdk/reply-payload.ts
  - 工具发送提取：src/plugin-sdk/tool-send.ts
  - 认证与 SSRF 策略：src/plugin-sdk/fetch-auth.ts、src/plugin-sdk/ssrf-policy.ts
  - 持久化去重：src/plugin-sdk/persistent-dedupe.ts
  - 通用工具与队列辅助：src/utils.ts、src/utils/queue-helpers.ts
  - 认证配置存储与刷新：src/agents/auth-profiles/store.ts、src/agents/auth-profiles/oauth.ts
  - 扩展 OAuth 示例：extensions/google-gemini-cli-auth/oauth.ts、extensions/minimax-portal-auth/oauth.ts

```mermaid
graph TB
subgraph "插件SDK"
A["file-lock.ts"]
B["keyed-async-queue.ts"]
C["runtime-store.ts"]
D["oauth-utils.ts"]
E["provider-auth-result.ts"]
F["webhook-targets.ts"]
G["webhook-request-guards.ts"]
H["webhook-memory-guards.ts"]
I["json-store.ts"]
J["run-command.ts"]
K["temp-path.ts"]
L["text-chunking.ts"]
M["boolean-param.ts"]
N["request-url.ts"]
O["channel-config-helpers.ts"]
P["status-helpers.ts"]
Q["inbound-envelope.ts"]
R["inbound-reply-dispatch.ts"]
S["outbound-media.ts"]
T["reply-payload.ts"]
U["tool-send.ts"]
V["fetch-auth.ts"]
W["ssrf-policy.ts"]
X["persistent-dedupe.ts"]
Y["index.ts"]
end
subgraph "通用工具"
Z["utils.ts"]
AA["queue-helpers.ts"]
end
subgraph "认证存储"
BB["auth-profiles/store.ts"]
CC["auth-profiles/oauth.ts"]
end
subgraph "扩展OAuth示例"
DD["google-gemini-cli-auth/oauth.ts"]
EE["minimax-portal-auth/oauth.ts"]
end
Y --> A
Y --> B
Y --> C
Y --> D
Y --> E
Y --> F
Y --> G
Y --> H
Y --> I
Y --> J
Y --> K
Y --> L
Y --> M
Y --> N
Y --> O
Y --> P
Y --> Q
Y --> R
Y --> S
Y --> T
Y --> U
Y --> V
Y --> W
Y --> X
Y --> Z
Y --> AA
Y --> BB
Y --> CC
Y --> DD
Y --> EE
```

图表来源
- [src/plugin-sdk/index.ts](file://src/plugin-sdk/index.ts#L1-L806)
- [src/plugin-sdk/file-lock.ts](file://src/plugin-sdk/file-lock.ts#L1-L162)
- [src/plugin-sdk/keyed-async-queue.ts](file://src/plugin-sdk/keyed-async-queue.ts#L1-L49)
- [src/plugin-sdk/runtime-store.ts](file://src/plugin-sdk/runtime-store.ts)
- [src/plugin-sdk/oauth-utils.ts](file://src/plugin-sdk/oauth-utils.ts)
- [src/plugin-sdk/provider-auth-result.ts](file://src/plugin-sdk/provider-auth-result.ts#L1-L47)
- [src/plugin-sdk/webhook-targets.ts](file://src/plugin-sdk/webhook-targets.ts)
- [src/plugin-sdk/webhook-request-guards.ts](file://src/plugin-sdk/webhook-request-guards.ts)
- [src/plugin-sdk/webhook-memory-guards.ts](file://src/plugin-sdk/webhook-memory-guards.ts)
- [src/plugin-sdk/json-store.ts](file://src/plugin-sdk/json-store.ts)
- [src/plugin-sdk/run-command.ts](file://src/plugin-sdk/run-command.ts)
- [src/plugin-sdk/temp-path.ts](file://src/plugin-sdk/temp-path.ts)
- [src/plugin-sdk/text-chunking.ts](file://src/plugin-sdk/text-chunking.ts)
- [src/plugin-sdk/boolean-param.ts](file://src/plugin-sdk/boolean-param.ts)
- [src/plugin-sdk/request-url.ts](file://src/plugin-sdk/request-url.ts)
- [src/plugin-sdk/channel-config-helpers.ts](file://src/plugin-sdk/channel-config-helpers.ts)
- [src/plugin-sdk/status-helpers.ts](file://src/plugin-sdk/status-helpers.ts)
- [src/plugin-sdk/inbound-envelope.ts](file://src/plugin-sdk/inbound-envelope.ts)
- [src/plugin-sdk/inbound-reply-dispatch.ts](file://src/plugin-sdk/inbound-reply-dispatch.ts)
- [src/plugin-sdk/outbound-media.ts](file://src/plugin-sdk/outbound-media.ts)
- [src/plugin-sdk/reply-payload.ts](file://src/plugin-sdk/reply-payload.ts)
- [src/plugin-sdk/tool-send.ts](file://src/plugin-sdk/tool-send.ts)
- [src/plugin-sdk/fetch-auth.ts](file://src/plugin-sdk/fetch-auth.ts)
- [src/plugin-sdk/ssrf-policy.ts](file://src/plugin-sdk/ssrf-policy.ts)
- [src/plugin-sdk/persistent-dedupe.ts](file://src/plugin-sdk/persistent-dedupe.ts)
- [src/utils.ts](file://src/utils.ts#L1-L395)
- [src/utils/queue-helpers.ts](file://src/utils/queue-helpers.ts#L1-L260)
- [src/agents/auth-profiles/store.ts](file://src/agents/auth-profiles/store.ts#L1-L510)
- [src/agents/auth-profiles/oauth.ts](file://src/agents/auth-profiles/oauth.ts#L158-L181)
- [extensions/google-gemini-cli-auth/oauth.ts](file://extensions/google-gemini-cli-auth/oauth.ts#L305-L344)
- [extensions/minimax-portal-auth/oauth.ts](file://extensions/minimax-portal-auth/oauth.ts#L219-L244)

章节来源
- [src/plugin-sdk/index.ts](file://src/plugin-sdk/index.ts#L1-L806)

## 核心组件
- 文件锁管理：提供可重试、可过期的文件级互斥锁，支持持有计数与清理。
- 异步队列：按键串行化任务，保证同键并发安全与顺序执行。
- 运行时存储：为插件运行时提供轻量级键值存储封装。
- OAuth 工具：生成 PKCE 验证器、构建 OAuth 认证结果。
- Webhook 安全与限流：注册目标、鉴权、请求体读取、速率限制与异常追踪。
- JSON 存储：原子写入与回退读取，保障数据一致性。
- 命令执行与临时路径：带超时的命令执行与安全的临时文件路径生成。
- 文本分片：按字符边界安全切分长文本，避免 UTF-16 代理对截断。
- 参数解析与 URL 处理：布尔参数读取、规范化请求 URL。
- 配置与状态辅助：通道配置基座、运行时状态快照构建。
- 入站信封与派发：构建入站消息信封、派发回复。
- 出站媒体与负载：出站媒体加载、负载组装与分块发送。
- 工具发送提取：从消息中提取工具调用载荷。
- 认证与 SSRF 策略：作用域令牌获取与主机白名单策略。
- 持久化去重：基于持久化缓存的重复消息检测。
- 通用工具与队列辅助：路径、字符串、时间格式化、队列容量与丢弃策略等。
- 认证配置存储与刷新：认证存储的读写锁、合并与迁移、OAuth 刷新。

章节来源
- [src/plugin-sdk/file-lock.ts](file://src/plugin-sdk/file-lock.ts#L1-L162)
- [src/plugin-sdk/keyed-async-queue.ts](file://src/plugin-sdk/keyed-async-queue.ts#L1-L49)
- [src/plugin-sdk/runtime-store.ts](file://src/plugin-sdk/runtime-store.ts)
- [src/plugin-sdk/oauth-utils.ts](file://src/plugin-sdk/oauth-utils.ts)
- [src/plugin-sdk/provider-auth-result.ts](file://src/plugin-sdk/provider-auth-result.ts#L1-L47)
- [src/plugin-sdk/webhook-targets.ts](file://src/plugin-sdk/webhook-targets.ts)
- [src/plugin-sdk/webhook-request-guards.ts](file://src/plugin-sdk/webhook-request-guards.ts)
- [src/plugin-sdk/webhook-memory-guards.ts](file://src/plugin-sdk/webhook-memory-guards.ts)
- [src/plugin-sdk/json-store.ts](file://src/plugin-sdk/json-store.ts)
- [src/plugin-sdk/run-command.ts](file://src/plugin-sdk/run-command.ts)
- [src/plugin-sdk/temp-path.ts](file://src/plugin-sdk/temp-path.ts)
- [src/plugin-sdk/text-chunking.ts](file://src/plugin-sdk/text-chunking.ts)
- [src/plugin-sdk/boolean-param.ts](file://src/plugin-sdk/boolean-param.ts)
- [src/plugin-sdk/request-url.ts](file://src/plugin-sdk/request-url.ts)
- [src/plugin-sdk/channel-config-helpers.ts](file://src/plugin-sdk/channel-config-helpers.ts)
- [src/plugin-sdk/status-helpers.ts](file://src/plugin-sdk/status-helpers.ts)
- [src/plugin-sdk/inbound-envelope.ts](file://src/plugin-sdk/inbound-envelope.ts)
- [src/plugin-sdk/inbound-reply-dispatch.ts](file://src/plugin-sdk/inbound-reply-dispatch.ts)
- [src/plugin-sdk/outbound-media.ts](file://src/plugin-sdk/outbound-media.ts)
- [src/plugin-sdk/reply-payload.ts](file://src/plugin-sdk/reply-payload.ts)
- [src/plugin-sdk/tool-send.ts](file://src/plugin-sdk/tool-send.ts)
- [src/plugin-sdk/fetch-auth.ts](file://src/plugin-sdk/fetch-auth.ts)
- [src/plugin-sdk/ssrf-policy.ts](file://src/plugin-sdk/ssrf-policy.ts)
- [src/plugin-sdk/persistent-dedupe.ts](file://src/plugin-sdk/persistent-dedupe.ts)
- [src/utils.ts](file://src/utils.ts#L1-L395)
- [src/utils/queue-helpers.ts](file://src/utils/queue-helpers.ts#L1-L260)
- [src/agents/auth-profiles/store.ts](file://src/agents/auth-profiles/store.ts#L1-L510)
- [src/agents/auth-profiles/oauth.ts](file://src/agents/auth-profiles/oauth.ts#L158-L181)

## 架构总览
下图展示插件 SDK 中“文件锁”“异步队列”“运行时存储”“OAuth 工具”“Webhook 安全”“JSON 存储”“命令执行与临时路径”“文本分片”“参数解析”“配置辅助”“状态构建”“入站信封与派发”“出站媒体与负载”“工具发送提取”“认证与 SSRF 策略”“持久化去重”以及“通用工具与队列辅助”的交互关系。

```mermaid
graph TB
FL["文件锁<br/>file-lock.ts"]
KA["异步队列<br/>keyed-async-queue.ts"]
RS["运行时存储<br/>runtime-store.ts"]
OU["OAuth 工具<br/>oauth-utils.ts"]
PAR["认证结果构建<br/>provider-auth-result.ts"]
WT["Webhook 目标<br/>webhook-targets.ts"]
WRG["Webhook 请求守卫<br/>webhook-request-guards.ts"]
WMG["Webhook 内存守卫<br/>webhook-memory-guards.ts"]
JS["JSON 存储<br/>json-store.ts"]
RC["命令执行<br/>run-command.ts"]
TP["临时路径<br/>temp-path.ts"]
TC["文本分片<br/>text-chunking.ts"]
BP["布尔参数<br/>boolean-param.ts"]
RU["请求URL<br/>request-url.ts"]
CCH["配置辅助<br/>channel-config-helpers.ts"]
SH["状态构建<br/>status-helpers.ts"]
IE["入站信封<br/>inbound-envelope.ts"]
IRD["入站派发<br/>inbound-reply-dispatch.ts"]
OM["出站媒体<br/>outbound-media.ts"]
RP["出站负载<br/>reply-payload.ts"]
TS["工具发送提取<br/>tool-send.ts"]
FA["认证作用域<br/>fetch-auth.ts"]
SP["SSRF 策略<br/>ssrf-policy.ts"]
PD["持久化去重<br/>persistent-dedupe.ts"]
UT["通用工具<br/>utils.ts"]
QH["队列辅助<br/>queue-helpers.ts"]
FL --> RS
KA --> RS
OU --> PAR
WT --> WRG
WRG --> WMG
JS --> RS
RC --> TP
TC --> RP
BP --> UT
RU --> UT
CCH --> SH
IE --> IRD
OM --> RP
TS --> UT
FA --> UT
SP --> UT
PD --> UT
UT --> QH
```

图表来源
- [src/plugin-sdk/file-lock.ts](file://src/plugin-sdk/file-lock.ts#L1-L162)
- [src/plugin-sdk/keyed-async-queue.ts](file://src/plugin-sdk/keyed-async-queue.ts#L1-L49)
- [src/plugin-sdk/runtime-store.ts](file://src/plugin-sdk/runtime-store.ts)
- [src/plugin-sdk/oauth-utils.ts](file://src/plugin-sdk/oauth-utils.ts)
- [src/plugin-sdk/provider-auth-result.ts](file://src/plugin-sdk/provider-auth-result.ts#L1-L47)
- [src/plugin-sdk/webhook-targets.ts](file://src/plugin-sdk/webhook-targets.ts)
- [src/plugin-sdk/webhook-request-guards.ts](file://src/plugin-sdk/webhook-request-guards.ts)
- [src/plugin-sdk/webhook-memory-guards.ts](file://src/plugin-sdk/webhook-memory-guards.ts)
- [src/plugin-sdk/json-store.ts](file://src/plugin-sdk/json-store.ts)
- [src/plugin-sdk/run-command.ts](file://src/plugin-sdk/run-command.ts)
- [src/plugin-sdk/temp-path.ts](file://src/plugin-sdk/temp-path.ts)
- [src/plugin-sdk/text-chunking.ts](file://src/plugin-sdk/text-chunking.ts)
- [src/plugin-sdk/boolean-param.ts](file://src/plugin-sdk/boolean-param.ts)
- [src/plugin-sdk/request-url.ts](file://src/plugin-sdk/request-url.ts)
- [src/plugin-sdk/channel-config-helpers.ts](file://src/plugin-sdk/channel-config-helpers.ts)
- [src/plugin-sdk/status-helpers.ts](file://src/plugin-sdk/status-helpers.ts)
- [src/plugin-sdk/inbound-envelope.ts](file://src/plugin-sdk/inbound-envelope.ts)
- [src/plugin-sdk/inbound-reply-dispatch.ts](file://src/plugin-sdk/inbound-reply-dispatch.ts)
- [src/plugin-sdk/outbound-media.ts](file://src/plugin-sdk/outbound-media.ts)
- [src/plugin-sdk/reply-payload.ts](file://src/plugin-sdk/reply-payload.ts)
- [src/plugin-sdk/tool-send.ts](file://src/plugin-sdk/tool-send.ts)
- [src/plugin-sdk/fetch-auth.ts](file://src/plugin-sdk/fetch-auth.ts)
- [src/plugin-sdk/ssrf-policy.ts](file://src/plugin-sdk/ssrf-policy.ts)
- [src/plugin-sdk/persistent-dedupe.ts](file://src/plugin-sdk/persistent-dedupe.ts)
- [src/utils.ts](file://src/utils.ts#L1-L395)
- [src/utils/queue-helpers.ts](file://src/utils/queue-helpers.ts#L1-L260)

## 详细组件分析

### 文件锁管理（file-lock）
- 功能概述
  - 提供可重试、指数退避与抖动的文件锁获取机制。
  - 支持“陈旧锁”检测（进程不存在或超过存活时间）并自动清理。
  - 持有计数与句柄复用，避免重复打开。
- 关键类型
  - FileLockOptions：重试次数、倍率、最小/最大超时、是否随机抖动；陈旧时间阈值。
  - FileLockHandle：包含锁路径与释放函数。
- 关键函数
  - acquireFileLock(filePath, options)：获取锁，内部处理重试与陈旧锁清理。
  - withFileLock(filePath, options, fn)：在锁保护下执行回调，确保 finally 释放。
- 使用场景
  - 多进程/多实例对同一资源（如配置文件、会话文件）的互斥访问。
- 错误处理
  - 超时抛出错误；陈旧锁自动清理后重试；最终失败抛出明确错误信息。
- 性能与内存
  - 采用指数退避+抖动降低竞争冲突；持有计数减少频繁 IO；异常路径通过 finally 保证释放。

```mermaid
flowchart TD
Start(["进入 acquireFileLock"]) --> Normalize["标准化文件路径并创建 .lock"]
Normalize --> TryOpen{"尝试以独占方式打开 .lock"}
TryOpen --> |成功| WritePayload["写入 PID 与创建时间"]
WritePayload --> Hold["记录持有状态并返回句柄"]
TryOpen --> |失败且非 EEXIST| ThrowErr["抛出错误"]
TryOpen --> |EEXIST| Stale{"判断是否陈旧锁"}
Stale --> |是| RemoveLock["删除 .lock 并重试"]
Stale --> |否| RetryDelay["计算延迟并等待"]
RetryDelay --> Attempts{"剩余重试次数 > 0 ?"}
RemoveLock --> Attempts
Attempts --> |是| TryOpen
Attempts --> |否| Timeout["抛出超时错误"]
Hold --> End(["返回 FileLockHandle"])
```

图表来源
- [src/plugin-sdk/file-lock.ts](file://src/plugin-sdk/file-lock.ts#L103-L148)

章节来源
- [src/plugin-sdk/file-lock.ts](file://src/plugin-sdk/file-lock.ts#L1-L162)

### 异步队列（keyed-async-queue）
- 功能概述
  - 按键维护“尾部 Promise”，确保同键任务串行执行，避免竞态。
  - 支持钩子：入队与 settle 回调，便于统计与可观测性。
- 关键类型
  - KeyedAsyncQueueHooks：onEnqueue、onSettle。
  - KeyedAsyncQueue：封装 Map<string, Promise<void>>。
- 关键函数
  - enqueueKeyedTask：入队并返回当前任务 Promise。
  - KeyedAsyncQueue.enqueue：面向对象封装。
- 使用场景
  - 同一会话/账户的连续操作（如消息发送、状态更新）需要严格顺序。
- 错误处理
  - 任一任务失败不影响后续任务入队；tail 清理在 finally 中完成。
- 性能与内存
  - Map 存储 tail，避免堆积；任务完成后清理对应键，防止内存泄漏。

```mermaid
sequenceDiagram
participant Dev as "插件代码"
participant Q as "KeyedAsyncQueue"
participant Tail as "Map 尾Promise"
Dev->>Q : enqueue(key, task)
Q->>Tail : 获取或初始化尾Promise
Tail-->>Q : previous
Q->>Q : previous.catch().then(task).finally(onSettle)
Q->>Tail : 设置 tail = 当前任务Promise
Q-->>Dev : 返回当前任务Promise
Note over Tail,Q : 任务完成后清理键，避免内存泄漏
```

图表来源
- [src/plugin-sdk/keyed-async-queue.ts](file://src/plugin-sdk/keyed-async-queue.ts#L6-L31)

章节来源
- [src/plugin-sdk/keyed-async-queue.ts](file://src/plugin-sdk/keyed-async-queue.ts#L1-L49)

### 运行时存储（runtime-store）
- 功能概述
  - 为插件运行时提供键值存储封装，便于跨模块共享状态。
- 使用场景
  - 缓存插件上下文、会话元数据、中间结果等。
- 注意事项
  - 仅适合进程内短期存储；持久化请使用 JSON 存储或文件锁保护的文件。

章节来源
- [src/plugin-sdk/runtime-store.ts](file://src/plugin-sdk/runtime-store.ts)

### OAuth 工具（oauth-utils 与 provider-auth-result）
- 功能概述
  - oauth-utils：生成 PKCE 验证器与表单编码。
  - provider-auth-result：根据 provider 与凭据构建 ProviderAuthResult，含默认模型与配置补丁。
- 使用场景
  - 插件完成 OAuth 授权后，将凭据注入到认证存储与配置中。
- 错误处理
  - 认证结果需校验 providerId、access、refresh、expires 等字段完整性。
- 最佳实践
  - 优先使用 provider-auth-result 统一构建认证结果，减少重复逻辑。

章节来源
- [src/plugin-sdk/oauth-utils.ts](file://src/plugin-sdk/oauth-utils.ts)
- [src/plugin-sdk/provider-auth-result.ts](file://src/plugin-sdk/provider-auth-result.ts#L1-L47)

### Webhook 安全与限流（webhook-targets、webhook-request-guards、webhook-memory-guards）
- 功能概述
  - webhook-targets：注册目标、解析鉴权、同步/异步解析单个目标。
  - webhook-request-guards：请求体读取、内容类型检查、并发/速率限制配置。
  - webhook-memory-guards：限流器、异常追踪计数器、固定窗口计数器。
- 使用场景
  - 插件接收外部 Webhook，需要鉴权、限流与异常监控。
- 错误处理
  - 非 POST 请求直接拒绝；非法 Content-Type 抛错；请求体过大或读取失败抛出特定错误类型。
- 性能与内存
  - 限流与异常计数器驻留内存，注意合理设置窗口与阈值，避免内存膨胀。

章节来源
- [src/plugin-sdk/webhook-targets.ts](file://src/plugin-sdk/webhook-targets.ts)
- [src/plugin-sdk/webhook-request-guards.ts](file://src/plugin-sdk/webhook-request-guards.ts)
- [src/plugin-sdk/webhook-memory-guards.ts](file://src/plugin-sdk/webhook-memory-guards.ts)

### JSON 存储（json-store）
- 功能概述
  - 原子写入与回退读取，避免部分写入导致的数据损坏。
- 使用场景
  - 配置文件、认证存储、会话元数据等需要强一致性的 JSON 数据。
- 错误处理
  - 写入失败回滚；读取失败返回默认值或 null。

章节来源
- [src/plugin-sdk/json-store.ts](file://src/plugin-sdk/json-store.ts)

### 命令执行与临时路径（run-command、temp-path）
- 功能概述
  - run-command：带超时的命令执行，返回结果与退出码。
  - temp-path：生成随机临时文件路径，支持 withTempDownloadPath 自动清理。
- 使用场景
  - 下载远程资源、执行外部工具、生成临时输出。
- 错误处理
  - 超时、非零退出码、IO 错误均需捕获并上报。

章节来源
- [src/plugin-sdk/run-command.ts](file://src/plugin-sdk/run-command.ts)
- [src/plugin-sdk/temp-path.ts](file://src/plugin-sdk/temp-path.ts)

### 文本分片（text-chunking）
- 功能概述
  - 按 UTF-16 边界安全切分文本，避免代理对被截断。
- 使用场景
  - 出站消息长度受限时的分段发送。
- 性能与内存
  - 切片过程中避免复制大块文本；合理设置分片大小。

章节来源
- [src/plugin-sdk/text-chunking.ts](file://src/plugin-sdk/text-chunking.ts)

### 参数解析与 URL 处理（boolean-param、request-url）
- 功能概述
  - boolean-param：读取布尔参数，支持多种输入形式。
  - request-url：规范化请求 URL，便于路由与鉴权。
- 使用场景
  - Webhook 或 HTTP 路由参数解析、URL 规范化。

章节来源
- [src/plugin-sdk/boolean-param.ts](file://src/plugin-sdk/boolean-param.ts)
- [src/plugin-sdk/request-url.ts](file://src/plugin-sdk/request-url.ts)

### 配置与状态辅助（channel-config-helpers、status-helpers）
- 功能概述
  - channel-config-helpers：通道配置基座、允许列表映射、格式化等。
  - status-helpers：构建运行时账户/通道状态快照与汇总。
- 使用场景
  - 插件在启动或运行时收集与展示状态信息。

章节来源
- [src/plugin-sdk/channel-config-helpers.ts](file://src/plugin-sdk/channel-config-helpers.ts)
- [src/plugin-sdk/status-helpers.ts](file://src/plugin-sdk/status-helpers.ts)

### 入站信封与派发（inbound-envelope、inbound-reply-dispatch）
- 功能概述
  - inbound-envelope：构建入站消息信封，抽取必要上下文。
  - inbound-reply-dispatch：根据配置派发回复，记录会话。
- 使用场景
  - 插件接收外部消息后的统一处理入口。

章节来源
- [src/plugin-sdk/inbound-envelope.ts](file://src/plugin-sdk/inbound-envelope.ts)
- [src/plugin-sdk/inbound-reply-dispatch.ts](file://src/plugin-sdk/inbound-reply-dispatch.ts)

### 出站媒体与负载（outbound-media、reply-payload）
- 功能概述
  - outbound-media：从 URL 加载出站媒体。
  - reply-payload：组装出站负载，支持分块文本与媒体、前置标题等。
- 使用场景
  - 发送富媒体消息、带附件的回复。

章节来源
- [src/plugin-sdk/outbound-media.ts](file://src/plugin-sdk/outbound-media.ts)
- [src/plugin-sdk/reply-payload.ts](file://src/plugin-sdk/reply-payload.ts)

### 工具发送提取（tool-send）
- 功能概述
  - 从消息中提取工具调用载荷，便于插件侧处理工具链。
- 使用场景
  - 基于用户指令触发工具调用。

章节来源
- [src/plugin-sdk/tool-send.ts](file://src/plugin-sdk/tool-send.ts)

### 认证与 SSRF 策略（fetch-auth、ssrf-policy）
- 功能概述
  - fetch-auth：作用域令牌提供者与降级回退。
  - ssrf-policy：主机名后缀白名单策略，判定 HTTPS URL 是否允许。
- 使用场景
  - HTTP 请求时注入认证头与限制私网访问。

章节来源
- [src/plugin-sdk/fetch-auth.ts](file://src/plugin-sdk/fetch-auth.ts)
- [src/plugin-sdk/ssrf-policy.ts](file://src/plugin-sdk/ssrf-policy.ts)

### 持久化去重（persistent-dedupe）
- 功能概述
  - 基于持久化缓存的重复消息检测，避免重复处理。
- 使用场景
  - Webhook 或消息流中的幂等处理。

章节来源
- [src/plugin-sdk/persistent-dedupe.ts](file://src/plugin-sdk/persistent-dedupe.ts)

### 通用工具与队列辅助（utils、queue-helpers）
- 功能概述
  - utils：路径、字符串、时间格式化、睡眠、正则转义、JSON 安全解析等。
  - queue-helpers：队列容量控制、丢弃策略、防抖、摘要提示、跨通道检测等。
- 使用场景
  - 日志、路径显示、字符串处理、队列节流与溢出摘要。

章节来源
- [src/utils.ts](file://src/utils.ts#L1-L395)
- [src/utils/queue-helpers.ts](file://src/utils/queue-helpers.ts#L1-L260)

### 认证配置存储与刷新（auth-profiles/store、auth-profiles/oauth）
- 功能概述
  - store：认证存储的加载、保存、合并、迁移与只读运行时视图。
  - oauth：OAuth 凭据刷新与健康度评估。
- 使用场景
  - 插件在运行时读取/更新认证配置，或在首次调用时自动刷新。
- 错误处理
  - 陈旧锁与文件 IO 异常需捕获；认证条目不合法时记录警告并跳过。

章节来源
- [src/agents/auth-profiles/store.ts](file://src/agents/auth-profiles/store.ts#L1-L510)
- [src/agents/auth-profiles/oauth.ts](file://src/agents/auth-profiles/oauth.ts#L158-L181)

### 扩展 OAuth 示例（google-gemini-cli-auth、minimax-portal-auth）
- 功能概述
  - google-gemini-cli-auth：本地回调等待授权码，构造 OAuth 流程。
  - minimax-portal-auth：轮询授权状态，动态调整轮询间隔，超时处理。
- 使用场景
  - 插件实现自定义 OAuth 登录流程。

章节来源
- [extensions/google-gemini-cli-auth/oauth.ts](file://extensions/google-gemini-cli-auth/oauth.ts#L305-L344)
- [extensions/minimax-portal-auth/oauth.ts](file://extensions/minimax-portal-auth/oauth.ts#L219-L244)

## 依赖关系分析
- 入口导出
  - src/plugin-sdk/index.ts 将各工具模块统一导出，形成插件 SDK 的“门面”，便于按需引入。
- 模块耦合
  - 文件锁与运行时存储：文件锁用于保护运行时存储的并发写入。
  - 异步队列与 Webhook：队列保证同键 Webhook 处理顺序；守卫与限流保障稳定性。
  - JSON 存储与认证存储：认证存储在写入时使用 JSON 存储与文件锁。
  - 工具函数与业务模块：utils 与 queue-helpers 被广泛用于路径、字符串、队列处理等。
- 循环依赖
  - 未发现直接循环依赖；各模块通过入口导出与类型约束保持清晰边界。

```mermaid
graph LR
IDX["index.ts 导出"] --> FL["file-lock.ts"]
IDX --> KA["keyed-async-queue.ts"]
IDX --> RS["runtime-store.ts"]
IDX --> OU["oauth-utils.ts"]
IDX --> PAR["provider-auth-result.ts"]
IDX --> WT["webhook-targets.ts"]
IDX --> WRG["webhook-request-guards.ts"]
IDX --> WMG["webhook-memory-guards.ts"]
IDX --> JS["json-store.ts"]
IDX --> RC["run-command.ts"]
IDX --> TP["temp-path.ts"]
IDX --> TC["text-chunking.ts"]
IDX --> BP["boolean-param.ts"]
IDX --> RU["request-url.ts"]
IDX --> CCH["channel-config-helpers.ts"]
IDX --> SH["status-helpers.ts"]
IDX --> IE["inbound-envelope.ts"]
IDX --> IRD["inbound-reply-dispatch.ts"]
IDX --> OM["outbound-media.ts"]
IDX --> RP["reply-payload.ts"]
IDX --> TS["tool-send.ts"]
IDX --> FA["fetch-auth.ts"]
IDX --> SP["ssrf-policy.ts"]
IDX --> PD["persistent-dedupe.ts"]
IDX --> UT["utils.ts"]
IDX --> QH["queue-helpers.ts"]
IDX --> BB["auth-profiles/store.ts"]
IDX --> CC["auth-profiles/oauth.ts"]
IDX --> DD["google-gemini-cli-auth/oauth.ts"]
IDX --> EE["minimax-portal-auth/oauth.ts"]
```

图表来源
- [src/plugin-sdk/index.ts](file://src/plugin-sdk/index.ts#L1-L806)

章节来源
- [src/plugin-sdk/index.ts](file://src/plugin-sdk/index.ts#L1-L806)

## 性能考量
- 文件锁
  - 指数退避+抖动降低热点竞争；持有计数减少 IO；建议合理设置陈旧阈值与重试上限。
- 异步队列
  - 同键串行化避免竞态；tail 清理防止内存泄漏；建议为高频键设置合理的超时与重试策略。
- Webhook
  - 固定窗口限流与异常计数器需结合业务流量设定；请求体大小与读取超时应与上游协商。
- JSON 存储
  - 原子写入减少碎片；大文件建议分块或外部存储；定期清理无效键。
- 文本分片
  - 避免在代理对边界处截断；分片大小与编码方式需匹配下游限制。
- 认证存储
  - 写入使用文件锁；合并与迁移尽量在空闲时段执行；只读运行时视图减少写放大。

## 故障排查指南
- 文件锁超时
  - 现象：获取锁抛出超时错误。
  - 排查：确认锁文件是否存在陈旧锁；检查进程是否存活；适当增大重试次数与超时。
- 异步队列卡住
  - 现象：同键任务长时间不前进。
  - 排查：查看 onSettle 钩子是否触发；检查 tail 是否被清理；定位阻塞任务。
- Webhook 400/404
  - 现象：鉴权失败或路径不匹配。
  - 排查：核对 Content-Type、目标路径与鉴权头；检查守卫配置与限流阈值。
- JSON 存储损坏
  - 现象：读取失败或解析报错。
  - 排查：确认写入是否原子；检查权限与磁盘空间；使用回退读取策略。
- 命令执行失败
  - 现象：超时、非零退出码。
  - 排查：检查命令参数与环境变量；查看日志输出；缩短超时或拆分任务。
- OAuth 授权失败
  - 现象：回调缺失、轮询超时。
  - 排查：确认端口开放与回调地址；检查轮询间隔与超时设置；查看扩展示例实现。

章节来源
- [src/plugin-sdk/file-lock.ts](file://src/plugin-sdk/file-lock.ts#L103-L148)
- [src/plugin-sdk/keyed-async-queue.ts](file://src/plugin-sdk/keyed-async-queue.ts#L6-L31)
- [src/plugin-sdk/webhook-request-guards.ts](file://src/plugin-sdk/webhook-request-guards.ts)
- [src/plugin-sdk/json-store.ts](file://src/plugin-sdk/json-store.ts)
- [src/plugin-sdk/run-command.ts](file://src/plugin-sdk/run-command.ts)
- [extensions/google-gemini-cli-auth/oauth.ts](file://extensions/google-gemini-cli-auth/oauth.ts#L305-L344)
- [extensions/minimax-portal-auth/oauth.ts](file://extensions/minimax-portal-auth/oauth.ts#L219-L244)

## 结论
本文档系统梳理了 OpenClaw 插件 SDK 的工具函数与助手 API，覆盖文件锁、异步队列、运行时存储、OAuth 工具、Webhook 安全与限流、JSON 存储、命令执行与临时路径、文本分片、参数解析、配置与状态辅助、入站/出站处理、工具发送提取、认证与 SSRF 策略、持久化去重及通用工具与队列辅助。建议在实际插件开发中：
- 优先使用 SDK 提供的统一导出入口；
- 对并发敏感的资源使用文件锁与异步队列；
- 对外接口使用 Webhook 守卫与限流；
- 对认证与配置变更使用 JSON 存储与文件锁；
- 对长文本与媒体消息使用分片与负载组装；
- 对 OAuth 流程参考扩展示例实现。

## 附录
- 入口导出一览：参见 src/plugin-sdk/index.ts 的导出清单，涵盖类型与工具函数。
- 最佳实践清单
  - 并发控制：文件锁 + 异步队列。
  - 稳定性：守卫 + 限流 + 异常计数。
  - 可靠性：原子写入 + 回退读取。
  - 可观测性：钩子回调 + 状态快照 + 日志。

章节来源
- [src/plugin-sdk/index.ts](file://src/plugin-sdk/index.ts#L1-L806)