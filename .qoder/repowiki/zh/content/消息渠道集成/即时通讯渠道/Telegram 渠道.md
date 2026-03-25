# Telegram 渠道

<cite>
**本文引用的文件**
- [docs/channels/telegram.md](file://docs/channels/telegram.md)
- [src/telegram/bot.ts](file://src/telegram/bot.ts)
- [src/telegram/webhook.ts](file://src/telegram/webhook.ts)
- [src/telegram/bot-handlers.ts](file://src/telegram/bot-handlers.ts)
- [src/telegram/bot-message.ts](file://src/telegram/bot-message.ts)
- [src/telegram/send.ts](file://src/telegram/send.ts)
- [src/telegram/format.ts](file://src/telegram/format.ts)
- [src/telegram/fetch.ts](file://src/telegram/fetch.ts)
- [src/telegram/group-access.ts](file://src/telegram/group-access.ts)
- [src/telegram/inline-buttons.ts](file://src/telegram/inline-buttons.ts)
- [src/telegram/targets.ts](file://src/telegram/targets.ts)
- [src/telegram/bot-updates.ts](file://src/telegram/bot-updates.ts)
- [extensions/telegram/src/channel.ts](file://extensions/telegram/src/channel.ts)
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
本文件为 Telegram 渠道的综合技术文档，覆盖从机器人创建、Webhook 配置到消息处理与用户交互的完整链路；同时深入讲解 Telegram 特有功能（内联键盘、文件大小限制、频道订阅、群组权限管理）、消息格式转换、媒体文件处理、用户身份验证与隐私设置，并提供配置示例、API 使用指南与常见问题解决方案。文档还总结了 Telegram 安全机制、速率限制与最佳实践建议，帮助开发者在生产环境中稳定运行。

## 项目结构
Telegram 渠道由“扩展层”和“核心实现层”两部分组成：
- 扩展层：负责通道能力暴露、账户与配置访问器、状态采集与启动流程等，位于 extensions/telegram。
- 核心实现层：负责 Bot 生命周期、Webhook 启动、消息处理、发送与格式化、网络与错误处理、权限控制等，位于 src/telegram。

```mermaid
graph TB
subgraph "扩展层"
EXT_CHANNEL["extensions/telegram/src/channel.ts<br/>通道插件入口"]
end
subgraph "核心实现层"
BOT["src/telegram/bot.ts<br/>创建与初始化 Bot"]
WEBHOOK["src/telegram/webhook.ts<br/>Webhook 服务器与 setWebhook"]
HANDLERS["src/telegram/bot-handlers.ts<br/>注册处理器与分发"]
MSG_PROC["src/telegram/bot-message.ts<br/>构建消息上下文与派发"]
SEND["src/telegram/send.ts<br/>发送/反应/投票/媒体处理"]
FORMAT["src/telegram/format.ts<br/>Markdown→HTML 转换与分块"]
FETCH["src/telegram/fetch.ts<br/>网络适配与 IPv4 回退"]
GROUP_ACCESS["src/telegram/group-access.ts<br/>群组策略与授权评估"]
INLINE["src/telegram/inline-buttons.ts<br/>内联按钮作用域解析"]
TARGETS["src/telegram/targets.ts<br/>目标解析与校验"]
UPDATES["src/telegram/bot-updates.ts<br/>去重与更新键"]
end
EXT_CHANNEL --> BOT
BOT --> HANDLERS
HANDLERS --> MSG_PROC
MSG_PROC --> SEND
SEND --> FORMAT
SEND --> FETCH
HANDLERS --> GROUP_ACCESS
HANDLERS --> INLINE
SEND --> TARGETS
BOT --> WEBHOOK
BOT --> UPDATES
```

图表来源
- [extensions/telegram/src/channel.ts](file://extensions/telegram/src/channel.ts#L111-L558)
- [src/telegram/bot.ts](file://src/telegram/bot.ts#L69-L417)
- [src/telegram/webhook.ts](file://src/telegram/webhook.ts#L77-L285)
- [src/telegram/bot-handlers.ts](file://src/telegram/bot-handlers.ts#L113-L200)
- [src/telegram/bot-message.ts](file://src/telegram/bot-message.ts#L27-L108)
- [src/telegram/send.ts](file://src/telegram/send.ts#L482-L778)
- [src/telegram/format.ts](file://src/telegram/format.ts#L110-L242)
- [src/telegram/fetch.ts](file://src/telegram/fetch.ts#L176-L202)
- [src/telegram/group-access.ts](file://src/telegram/group-access.ts#L119-L206)
- [src/telegram/inline-buttons.ts](file://src/telegram/inline-buttons.ts#L43-L68)
- [src/telegram/targets.ts](file://src/telegram/targets.ts#L91-L121)
- [src/telegram/bot-updates.ts](file://src/telegram/bot-updates.ts#L32-L68)

章节来源
- [extensions/telegram/src/channel.ts](file://extensions/telegram/src/channel.ts#L111-L558)
- [src/telegram/bot.ts](file://src/telegram/bot.ts#L69-L417)

## 核心组件
- Bot 创建与生命周期：负责创建 grammY Bot、注入节流器、去重、顺序化、中间件日志、更新偏移水位持久化等。
- Webhook：本地 HTTP 服务、回调处理、setWebhook 注册、健康检查端点、证书支持、关闭清理。
- 消息处理管线：构建上下文、评估访问策略、分发到会话路由、回复与流式预览。
- 发送与格式化：文本 HTML 渲染、Markdown 分块、媒体下载与类型判定、视频/语音/动画特化、反应与投票。
- 权限与策略：DM/群组策略、允许列表、提及要求、覆盖授权、线程绑定。
- 内联按钮：作用域解析与启用开关。
- 目标解析：聊天 ID/用户名/链接标准化、主题线程解析。
- 网络与错误：IPv4 回退、DNS 结果顺序、超时与代理、可恢复错误重试。

章节来源
- [src/telegram/bot.ts](file://src/telegram/bot.ts#L69-L417)
- [src/telegram/webhook.ts](file://src/telegram/webhook.ts#L77-L285)
- [src/telegram/bot-handlers.ts](file://src/telegram/bot-handlers.ts#L113-L200)
- [src/telegram/bot-message.ts](file://src/telegram/bot-message.ts#L27-L108)
- [src/telegram/send.ts](file://src/telegram/send.ts#L482-L778)
- [src/telegram/format.ts](file://src/telegram/format.ts#L110-L242)
- [src/telegram/fetch.ts](file://src/telegram/fetch.ts#L176-L202)
- [src/telegram/group-access.ts](file://src/telegram/group-access.ts#L119-L206)
- [src/telegram/inline-buttons.ts](file://src/telegram/inline-buttons.ts#L43-L68)
- [src/telegram/targets.ts](file://src/telegram/targets.ts#L91-L121)
- [src/telegram/bot-updates.ts](file://src/telegram/bot-updates.ts#L32-L68)

## 架构总览
下图展示从扩展入口到核心实现的消息处理与发送路径，以及 Webhook 启动与 Bot 初始化的关系。

```mermaid
sequenceDiagram
participant Ext as "扩展 : channel.ts"
participant Bot as "核心 : bot.ts"
participant W as "核心 : webhook.ts"
participant H as "核心 : bot-handlers.ts"
participant M as "核心 : bot-message.ts"
participant S as "核心 : send.ts"
Ext->>Bot : startAccount()/monitorTelegramProvider()
Bot->>Bot : 初始化 Bot/中间件/去重/顺序化
alt webhook 模式
Bot->>W : createTelegramBot() + startTelegramWebhook()
W-->>Bot : setWebhook 成功/失败
else 长轮询模式
Bot->>Bot : 运行 getUpdates 循环
end
H->>M : 构建消息上下文并派发
M->>S : 发送文本/媒体/反应/投票
S-->>M : 返回 messageId/chatId
M-->>H : 完成会话处理
```

图表来源
- [extensions/telegram/src/channel.ts](file://extensions/telegram/src/channel.ts#L456-L503)
- [src/telegram/bot.ts](file://src/telegram/bot.ts#L69-L417)
- [src/telegram/webhook.ts](file://src/telegram/webhook.ts#L77-L285)
- [src/telegram/bot-handlers.ts](file://src/telegram/bot-handlers.ts#L113-L200)
- [src/telegram/bot-message.ts](file://src/telegram/bot-message.ts#L27-L108)
- [src/telegram/send.ts](file://src/telegram/send.ts#L482-L778)

## 详细组件分析

### 组件一：Bot 创建与运行（长轮询/Webhook）
- 功能要点
  - 创建 grammY Bot，注入 apiThrottler、错误捕获、中间件日志、更新去重与顺序化。
  - 支持自定义 fetch 与超时；根据配置决定是否注入 fetch 与 timeoutSeconds。
  - 维护 pending/完成的 update_id 水位，确保不丢失或重复处理。
  - 注册原生命令菜单、消息处理器、线程绑定管理器。
- 关键参数
  - token、accountId、proxyFetch、config、updateOffset、测试用时序参数。
- 运行模式
  - 长轮询：通过 grammY Runner 获取更新；Webhook：本地 HTTP 服务 + setWebhook。

```mermaid
flowchart TD
Start(["创建 Bot"]) --> Throttle["注入 apiThrottler"]
Throttle --> Catch["安装错误捕获"]
Catch --> Dedupe["创建更新去重缓存"]
Dedupe --> Seq["sequentialize 按聊天/话题顺序执行"]
Seq --> Logger["中间件日志记录"]
Logger --> Handlers["注册处理器/原生命令/线程绑定"]
Handlers --> Mode{"选择运行模式"}
Mode --> |Webhook| Webhook["启动本地 HTTP 服务<br/>setWebhook 注册"]
Mode --> |Polling| Poll["grammy getUpdates 循环"]
Webhook --> End(["就绪"])
Poll --> End
```

图表来源
- [src/telegram/bot.ts](file://src/telegram/bot.ts#L69-L417)
- [src/telegram/webhook.ts](file://src/telegram/webhook.ts#L77-L285)

章节来源
- [src/telegram/bot.ts](file://src/telegram/bot.ts#L69-L417)
- [src/telegram/webhook.ts](file://src/telegram/webhook.ts#L77-L285)

### 组件二：Webhook 配置与回调处理
- 功能要点
  - 本地 HTTP 服务器监听指定 host/port/path；健康检查端点 /healthz。
  - 基于 secretToken 校验回调来源；限制请求体大小与读取超时。
  - 调用 grammY webhookCallback 处理 update；记录诊断事件。
  - setWebhook 注册，支持证书文件；异常时清理资源。
- 安全与稳定性
  - 必须提供非空 webhookSecret；对超大/超时/连接关闭进行明确响应码。
  - 诊断心跳与错误日志联动，便于排障。

```mermaid
sequenceDiagram
participant Client as "Telegram 服务器"
participant Server as "本地 HTTP 服务"
participant Handler as "webhookCallback"
participant Bot as "grammy Bot"
Client->>Server : POST /telegram-webhook
Server->>Server : 校验 X-Telegram-Bot-API-Secret-Token
Server->>Handler : 解析 JSON 并回调
Handler->>Bot : 中间件/路由处理
Bot-->>Handler : 处理结果
Handler-->>Server : 返回 200/4xx
Server-->>Client : 响应
```

图表来源
- [src/telegram/webhook.ts](file://src/telegram/webhook.ts#L127-L219)
- [src/telegram/webhook.ts](file://src/telegram/webhook.ts#L237-L255)

章节来源
- [src/telegram/webhook.ts](file://src/telegram/webhook.ts#L77-L285)

### 组件三：消息处理与会话派发
- 功能要点
  - 构建 Telegram 消息上下文（含媒体、回复目标、线程、历史）。
  - 评估 DM/群组策略、允许列表、提及要求、覆盖授权。
  - 将消息派发给对应会话与代理，支持流式预览与分块。
- 错误兜底
  - 处理异常时向用户发送“处理失败”的提示消息。

```mermaid
flowchart TD
U["收到 Telegram 更新"] --> Ctx["构建消息上下文"]
Ctx --> Policy{"评估访问策略"}
Policy --> |拒绝| Skip["跳过/记录原因"]
Policy --> |允许| Route["解析会话键/路由"]
Route --> Dispatch["派发到代理/会话"]
Dispatch --> Reply["生成/流式发送回复"]
Reply --> Done(["完成"])
Skip --> Done
```

图表来源
- [src/telegram/bot-message.ts](file://src/telegram/bot-message.ts#L27-L108)
- [src/telegram/bot-handlers.ts](file://src/telegram/bot-handlers.ts#L113-L200)
- [src/telegram/group-access.ts](file://src/telegram/group-access.ts#L119-L206)

章节来源
- [src/telegram/bot-message.ts](file://src/telegram/bot-message.ts#L27-L108)
- [src/telegram/bot-handlers.ts](file://src/telegram/bot-handlers.ts#L113-L200)
- [src/telegram/group-access.ts](file://src/telegram/group-access.ts#L119-L206)

### 组件四：发送与媒体处理
- 文本发送
  - HTML 渲染与回退：HTML 解析失败自动降级为纯文本。
  - Markdown 分块：按 Telegram HTML 字符限制拆分，保留样式与链接。
  - 链接预览：默认开启，可通过配置关闭。
- 媒体发送
  - 支持图片、视频、音频、动画、文档；视频可转为视频消息（voice note）。
  - 媒体大小限制：默认 100MB，可配置；超限提示与日志记录。
  - 帧标题与后续文本分离：当 caption 超限时，先发媒体再发正文。
- 反应与投票
  - setMessageReaction 支持添加/移除；投票支持匿名/公开、时长等 Telegram 专属参数。
- 线程与回复
  - 自动处理 message_thread_id；对论坛主题进行特殊处理（thread_id=1 时省略）。

```mermaid
flowchart TD
In(["输入: 文本/媒体/按钮"]) --> Normalize["解析目标/线程/回复参数"]
Normalize --> Html["渲染 HTML/Markdown 分块"]
Html --> Media{"是否有媒体?"}
Media --> |是| Load["下载/加载媒体(受大小限制)"]
Load --> Type["判定类型(图片/视频/音频/文档/动画)"]
Type --> SendMedia["发送媒体(可能拆分 caption)"]
Media --> |否| SendText["发送文本(HTML/回退)"]
SendMedia --> React["可选: 发送反应/投票"]
SendText --> React
React --> Done(["记录活动/返回 messageId"])
```

图表来源
- [src/telegram/send.ts](file://src/telegram/send.ts#L482-L778)
- [src/telegram/format.ts](file://src/telegram/format.ts#L110-L242)
- [src/telegram/format.ts](file://src/telegram/format.ts#L354-L372)

章节来源
- [src/telegram/send.ts](file://src/telegram/send.ts#L482-L778)
- [src/telegram/format.ts](file://src/telegram/format.ts#L110-L242)
- [src/telegram/format.ts](file://src/telegram/format.ts#L354-L372)

### 组件五：权限与群组策略
- DM 策略
  - pairing（默认）、allowlist、open、disabled；支持 allowFrom 数字 ID 列表。
- 群组策略
  - open、allowlist（默认）、disabled；支持 groupAllowFrom 与 per-group/per-topic 覆盖。
  - requireMention 控制群组回复是否必须提及机器人。
- 授权评估
  - 基础开关与覆盖授权、sender 允许列表、空允许列表保护、策略继承与覆盖优先级。

```mermaid
flowchart TD
Req["入站消息"] --> Base{"基础允许?"}
Base --> |否| Deny["拒绝: group-disabled/topic-disabled/override-unauthorized"]
Base --> |是| Policy{"群组策略评估"}
Policy --> |disabled| Deny
Policy --> |allowlist| Allowlist{"sender 是否允许?"}
Allowlist --> |否| Deny
Allowlist --> |是| Allow["允许进入会话"]
Policy --> |open| Allow
```

图表来源
- [src/telegram/group-access.ts](file://src/telegram/group-access.ts#L119-L206)

章节来源
- [src/telegram/group-access.ts](file://src/telegram/group-access.ts#L119-L206)

### 组件六：内联键盘与按钮作用域
- 作用域解析
  - off/dm/group/all/allowlist（默认），支持 capabilities 配置与数组形式兼容。
- 插件侧启用
  - 通过扩展层 resolveTelegramInlineButtonsScope 判断是否启用。

章节来源
- [src/telegram/inline-buttons.ts](file://src/telegram/inline-buttons.ts#L43-L68)
- [extensions/telegram/src/channel.ts](file://extensions/telegram/src/channel.ts#L135-L143)

### 组件七：目标解析与线程参数
- 目标解析
  - 支持 chatId、t.me 链接、@username、内部前缀；统一标准化。
- 线程参数
  - 支持 :topic: 或 :threadId 形式；论坛主题特殊处理（thread_id=1 不传）。

章节来源
- [src/telegram/targets.ts](file://src/telegram/targets.ts#L91-L121)

### 组件八：网络与错误处理
- 网络适配
  - 自动选择 IPv4/IPv6、DNS 结果顺序调整；全局 undici Dispatcher 注入以保持一致性。
- 错误回退
  - 对特定网络错误（如 ETIMEDOUT/ENETUNREACH）触发 IPv4 回退并重试一次。
- 超时与代理
  - 支持配置 timeoutSeconds；可注入自定义 fetch 与代理。

章节来源
- [src/telegram/fetch.ts](file://src/telegram/fetch.ts#L176-L202)

## 依赖关系分析
- 扩展层依赖核心实现层提供的运行时函数（发送、探测、审计、状态汇总等）。
- 核心实现层之间耦合度低，职责清晰：Bot 负责生命周期与中间件；Webhook 负责外部接入；Handlers 负责策略与派发；Send 负责输出；Format/Fetch 提供格式化与网络能力。
- 通过配置与账户解析，实现多账号隔离与默认账号回退。

```mermaid
graph LR
EXT["extensions/telegram/src/channel.ts"] --> BOT["src/telegram/bot.ts"]
EXT --> SEND["src/telegram/send.ts"]
EXT --> WEBHOOK["src/telegram/webhook.ts"]
BOT --> HANDLERS["src/telegram/bot-handlers.ts"]
HANDLERS --> MSG_PROC["src/telegram/bot-message.ts"]
SEND --> FORMAT["src/telegram/format.ts"]
SEND --> FETCH["src/telegram/fetch.ts"]
HANDLERS --> GROUP_ACCESS["src/telegram/group-access.ts"]
HANDLERS --> INLINE["src/telegram/inline-buttons.ts"]
SEND --> TARGETS["src/telegram/targets.ts"]
BOT --> UPDATES["src/telegram/bot-updates.ts"]
```

图表来源
- [extensions/telegram/src/channel.ts](file://extensions/telegram/src/channel.ts#L111-L558)
- [src/telegram/bot.ts](file://src/telegram/bot.ts#L69-L417)
- [src/telegram/webhook.ts](file://src/telegram/webhook.ts#L77-L285)
- [src/telegram/bot-handlers.ts](file://src/telegram/bot-handlers.ts#L113-L200)
- [src/telegram/bot-message.ts](file://src/telegram/bot-message.ts#L27-L108)
- [src/telegram/send.ts](file://src/telegram/send.ts#L482-L778)
- [src/telegram/format.ts](file://src/telegram/format.ts#L110-L242)
- [src/telegram/fetch.ts](file://src/telegram/fetch.ts#L176-L202)
- [src/telegram/group-access.ts](file://src/telegram/group-access.ts#L119-L206)
- [src/telegram/inline-buttons.ts](file://src/telegram/inline-buttons.ts#L43-L68)
- [src/telegram/targets.ts](file://src/telegram/targets.ts#L91-L121)
- [src/telegram/bot-updates.ts](file://src/telegram/bot-updates.ts#L32-L68)

章节来源
- [extensions/telegram/src/channel.ts](file://extensions/telegram/src/channel.ts#L111-L558)
- [src/telegram/bot.ts](file://src/telegram/bot.ts#L69-L417)
- [src/telegram/webhook.ts](file://src/telegram/webhook.ts#L77-L285)
- [src/telegram/bot-handlers.ts](file://src/telegram/bot-handlers.ts#L113-L200)
- [src/telegram/bot-message.ts](file://src/telegram/bot-message.ts#L27-L108)
- [src/telegram/send.ts](file://src/telegram/send.ts#L482-L778)
- [src/telegram/format.ts](file://src/telegram/format.ts#L110-L242)
- [src/telegram/fetch.ts](file://src/telegram/fetch.ts#L176-L202)
- [src/telegram/group-access.ts](file://src/telegram/group-access.ts#L119-L206)
- [src/telegram/inline-buttons.ts](file://src/telegram/inline-buttons.ts#L43-L68)
- [src/telegram/targets.ts](file://src/telegram/targets.ts#L91-L121)
- [src/telegram/bot-updates.ts](file://src/telegram/bot-updates.ts#L32-L68)

## 性能考量
- 流式预览与分块
  - 文本分块按 HTML 字符限制与 Markdown IR 计算，避免超限重试。
  - 媒体与文本分离发送，减少 caption 超限导致的失败重试。
- 并发与顺序
  - grammY sequentialize 保证同一聊天/话题内的消息顺序；runner sink 并发受 agents.defaults.maxConcurrent 控制。
- 网络优化
  - IPv4 回退与 DNS 结果顺序调整，提升不稳定网络下的成功率。
- 超时与代理
  - 可配置 timeoutSeconds；支持自定义 fetch 与代理，降低外部网络抖动影响。

## 故障排查指南
- 常见问题
  - Bot 不响应非提及群组消息：检查隐私模式与 requireMention；必要时禁用隐私模式并重新加群。
  - 命令部分生效或完全失效：确认发送者授权（pairing/allowFrom）与组策略；setMyCommands 失败通常为 DNS/HTTPS 到 api.telegram.org 受阻。
  - 轮询/网络不稳定：Node 22+ 与自定义 fetch 类型不匹配可能导致立即中止；IPv6 不通时触发网络回退。
  - Webhook 报错：确认 webhookSecret 非空、路径与方法正确、请求体大小与超时限制。
- 诊断工具
  - 通道状态与审计：扩展层提供 status/audit 接口，收集组成员与未提及组状态。
  - 诊断事件：Webhook 收发与错误事件记录，便于定位。

章节来源
- [docs/channels/telegram.md](file://docs/channels/telegram.md#L765-L800)
- [src/telegram/webhook.ts](file://src/telegram/webhook.ts#L127-L219)
- [extensions/telegram/src/channel.ts](file://extensions/telegram/src/channel.ts#L370-L454)

## 结论
本方案以 grammY 为核心，结合扩展层能力，提供了生产级的 Telegram 渠道集成：支持长轮询与 Webhook、完善的权限与群组策略、健壮的媒体与文本处理、灵活的内联按钮与线程绑定、以及针对网络环境的适配与回退。配合配置参考与故障排查指南，可在多账号、多策略场景下稳定运行。

## 附录
- 配置参考与示例
  - 令牌与 DM 策略、群组策略、提及行为、流式预览、HTML 回退、内联按钮、动作开关、媒体大小限制、超时与代理、命令菜单、Webhook 参数等。
- API 使用指南
  - 发送文本/媒体/反应/投票；解析目标与线程；处理媒体大小限制与分块；内联按钮与回调数据传递。
- 最佳实践
  - 明确 DM/群组策略与允许列表；合理设置流式预览与分块；使用 Webhook 时务必配置 webhookSecret；在不稳定网络环境下启用 IPv4 回退；定期审计组成员与未提及组状态。

章节来源
- [docs/channels/telegram.md](file://docs/channels/telegram.md#L24-L800)
- [src/telegram/send.ts](file://src/telegram/send.ts#L482-L778)
- [src/telegram/inline-buttons.ts](file://src/telegram/inline-buttons.ts#L43-L68)
- [src/telegram/fetch.ts](file://src/telegram/fetch.ts#L176-L202)
- [extensions/telegram/src/channel.ts](file://extensions/telegram/src/channel.ts#L314-L370)