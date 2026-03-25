# Telegram 集成

<cite>
**本文引用的文件**
- [extensions/telegram/index.ts](file://extensions/telegram/index.ts)
- [extensions/telegram/src/channel.ts](file://extensions/telegram/src/channel.ts)
- [extensions/telegram/src/runtime.ts](file://extensions/telegram/src/runtime.ts)
- [src/telegram/bot.ts](file://src/telegram/bot.ts)
- [src/telegram/webhook.ts](file://src/telegram/webhook.ts)
- [src/telegram/send.ts](file://src/telegram/send.ts)
- [src/telegram/accounts.ts](file://src/telegram/accounts.ts)
- [src/telegram/fetch.ts](file://src/telegram/fetch.ts)
- [src/telegram/format.ts](file://src/telegram/format.ts)
- [docs/zh-CN/channels/grammy.md](file://docs/zh-CN/channels/grammy.md)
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
本文件系统性介绍 OpenClaw 中的 Telegram 集成功能，涵盖以下方面：
- 使用 grammY 框架对接 Telegram Bot API，包括长轮询与 Webhook 模式
- 配置流程、令牌管理与多账户支持
- Telegram 特有功能：内联键盘、文件上传/下载、频道订阅、群组管理
- 消息格式化、安全设置、错误处理与性能优化建议
- 实际使用示例与最佳实践

## 项目结构
Telegram 集成由“插件层”和“核心实现层”两部分组成：
- 插件层负责注册通道能力、配置校验、运行时注入与状态采集
- 核心实现层负责 Bot 生命周期、消息处理、发送、Webhook、网络与格式化等

```mermaid
graph TB
subgraph "插件层"
EXT_INDEX["extensions/telegram/index.ts"]
EXT_CHANNEL["extensions/telegram/src/channel.ts"]
EXT_RUNTIME["extensions/telegram/src/runtime.ts"]
end
subgraph "核心实现层"
BOT["src/telegram/bot.ts"]
WEBHOOK["src/telegram/webhook.ts"]
SEND["src/telegram/send.ts"]
ACCOUNTS["src/telegram/accounts.ts"]
FETCH["src/telegram/fetch.ts"]
FORMAT["src/telegram/format.ts"]
end
EXT_INDEX --> EXT_CHANNEL
EXT_CHANNEL --> EXT_RUNTIME
EXT_CHANNEL --> BOT
EXT_CHANNEL --> SEND
EXT_CHANNEL --> WEBHOOK
EXT_CHANNEL --> ACCOUNTS
BOT --> SEND
BOT --> FETCH
SEND --> FORMAT
WEBHOOK --> BOT
```

图表来源
- [extensions/telegram/index.ts](file://extensions/telegram/index.ts#L1-L18)
- [extensions/telegram/src/channel.ts](file://extensions/telegram/src/channel.ts#L1-L558)
- [extensions/telegram/src/runtime.ts](file://extensions/telegram/src/runtime.ts#L1-L7)
- [src/telegram/bot.ts](file://src/telegram/bot.ts#L1-L417)
- [src/telegram/webhook.ts](file://src/telegram/webhook.ts#L1-L285)
- [src/telegram/send.ts](file://src/telegram/send.ts#L1-L800)
- [src/telegram/accounts.ts](file://src/telegram/accounts.ts#L1-L209)
- [src/telegram/fetch.ts](file://src/telegram/fetch.ts#L1-L209)
- [src/telegram/format.ts](file://src/telegram/format.ts#L1-L372)

章节来源
- [extensions/telegram/index.ts](file://extensions/telegram/index.ts#L1-L18)
- [extensions/telegram/src/channel.ts](file://extensions/telegram/src/channel.ts#L1-L558)
- [extensions/telegram/src/runtime.ts](file://extensions/telegram/src/runtime.ts#L1-L7)
- [src/telegram/bot.ts](file://src/telegram/bot.ts#L1-L417)
- [src/telegram/webhook.ts](file://src/telegram/webhook.ts#L1-L285)
- [src/telegram/send.ts](file://src/telegram/send.ts#L1-L800)
- [src/telegram/accounts.ts](file://src/telegram/accounts.ts#L1-L209)
- [src/telegram/fetch.ts](file://src/telegram/fetch.ts#L1-L209)
- [src/telegram/format.ts](file://src/telegram/format.ts#L1-L372)

## 核心组件
- 插件注册与运行时注入
  - 插件入口负责注册 Telegram 通道，并将运行时注入到插件作用域中，供通道方法使用。
- 通道适配器
  - 提供配对、安全策略、目录、消息动作、分组策略、线程模式、出站发送等能力。
- Bot 创建与生命周期
  - 基于 grammY 构建 Bot，启用速率限制、去重、顺序化、更新水位持久化、错误捕获等。
- 发送与格式化
  - 统一封装文本、媒体、投票、反应等发送逻辑；支持 HTML/Markdown 渲染、链接预览、内联键盘。
- Webhook 服务
  - 提供本地 HTTP 服务器、签名验证、健康检查、允许更新类型过滤、证书上传。
- 账户与令牌
  - 多账户解析、默认账户回退、令牌来源优先级（环境变量、tokenFile、配置）、重复令牌检测。
- 网络与容错
  - 自动 IPv4 回退、DNS 结果排序、全局调度器替换、超时与代理 Fetch 包装。

章节来源
- [extensions/telegram/src/channel.ts](file://extensions/telegram/src/channel.ts#L111-L558)
- [src/telegram/bot.ts](file://src/telegram/bot.ts#L69-L417)
- [src/telegram/send.ts](file://src/telegram/send.ts#L482-L800)
- [src/telegram/webhook.ts](file://src/telegram/webhook.ts#L77-L285)
- [src/telegram/accounts.ts](file://src/telegram/accounts.ts#L166-L209)
- [src/telegram/fetch.ts](file://src/telegram/fetch.ts#L177-L202)

## 架构总览
下图展示从配置到消息发送与 Webhook 接收的端到端流程：

```mermaid
sequenceDiagram
participant User as "用户/CLI"
participant Plugin as "Telegram 插件"
participant Bot as "grammy Bot"
participant API as "Telegram Bot API"
participant Webhook as "Webhook 服务器"
User->>Plugin : "配置/启动/停止"
Plugin->>Bot : "创建 Bot含速率限制/去重/顺序化"
Bot->>API : "初始化/获取机器人信息"
alt "Webhook 模式"
Plugin->>Webhook : "启动本地 HTTP 服务"
Webhook->>API : "setWebhook带密钥/允许更新/证书"
API-->>Webhook : "回调推送更新"
Webhook->>Bot : "回调处理更新"
else "长轮询模式"
Bot->>API : "轮询拉取更新"
Bot->>Bot : "去重/顺序化/处理"
end
Plugin->>API : "发送消息/媒体/投票/反应"
API-->>Plugin : "返回消息 ID/状态"
```

图表来源
- [extensions/telegram/src/channel.ts](file://extensions/telegram/src/channel.ts#L456-L558)
- [src/telegram/bot.ts](file://src/telegram/bot.ts#L69-L417)
- [src/telegram/webhook.ts](file://src/telegram/webhook.ts#L77-L285)
- [src/telegram/send.ts](file://src/telegram/send.ts#L482-L800)

## 详细组件分析

### 插件与通道适配器
- 注册与运行时
  - 插件在注册时注入运行时，使通道方法可访问底层能力（发送、探测、审计等）。
- 通道能力
  - 支持聊天类型：私聊、群组、频道、话题线程
  - 功能：反应、线程、媒体、投票、原生命令
  - 安全：基于 allowFrom 的白名单策略、群组路由警告收集
  - 分组：按群组/话题线程解析策略、工具调用策略
  - 目录：从配置解析群组与用户
  - 出站：文本分块（Markdown）、投票最大选项数限制、回复/引用参数
  - 状态：探针、审计、快照构建、重复令牌检测
  - 网关：启动/注销账户、清理令牌字段、写回配置

```mermaid
classDiagram
class ChannelPlugin {
+id : string
+meta
+onboarding
+pairing
+capabilities
+reload
+configSchema
+config
+security
+groups
+threading
+messaging
+directory
+actions
+setup
+outbound
+status
+gateway
}
class Runtime {
+channel.telegram.*
}
ChannelPlugin --> Runtime : "依赖运行时"
```

图表来源
- [extensions/telegram/src/channel.ts](file://extensions/telegram/src/channel.ts#L111-L558)
- [extensions/telegram/src/runtime.ts](file://extensions/telegram/src/runtime.ts#L1-L7)

章节来源
- [extensions/telegram/index.ts](file://extensions/telegram/index.ts#L1-L18)
- [extensions/telegram/src/channel.ts](file://extensions/telegram/src/channel.ts#L111-L558)
- [extensions/telegram/src/runtime.ts](file://extensions/telegram/src/runtime.ts#L1-L7)

### Bot 创建与中间件管线
- 初始化
  - 解析账户配置、网络与超时、构造 ApiClient（可选自定义 fetch 与超时）
  - 启用 apiThrottler 速率限制
  - 全局错误捕获
- 更新去重与顺序化
  - 基于 update_id 与聊天键的顺序化执行
  - 去重缓存与安全水位持久化，避免跳过或重复处理
- 日志与可观测性
  - 可选记录原始更新（裁剪），便于调试
- 消息处理
  - 注册原生命令、消息处理器、线程绑定管理器、历史窗口与会话存储

```mermaid
flowchart TD
Start(["创建 Bot"]) --> Cfg["解析账户/网络/超时"]
Cfg --> Client["构造 ApiClient可选 fetch/timeout"]
Client --> Throttle["启用速率限制"]
Throttle --> Dedupe["更新去重/顺序化"]
Dedupe --> Logger["可选记录原始更新"]
Logger --> Handlers["注册处理器/命令/线程绑定"]
Handlers --> Run(["运行中"])
```

图表来源
- [src/telegram/bot.ts](file://src/telegram/bot.ts#L69-L417)

章节来源
- [src/telegram/bot.ts](file://src/telegram/bot.ts#L69-L417)

### 发送流程与格式化
- 发送接口
  - 文本：支持 HTML 渲染、Markdown 表格模式、链接预览开关、静默通知、回复/引用、内联键盘
  - 媒体：自动识别 GIF/图片/视频/音频/文档，支持 asVoice/asVideoNote，拆分过长 caption 并追加文本
  - 投票：标准化输入，限制最大选项数
  - 反应：封装 reaction API
- 错误处理
  - HTML 解析回退（先尝试 HTML，失败则纯文本）
  - 线程不存在回退（移除 thread_id 再试）
  - 聊天未找到包装（提供更明确的提示）
  - 可重试网络错误判定
- 格式化
  - Markdown 到 HTML（Telegram 风格标签、Spoiler、代码块、链接）
  - 文件引用包裹（防止域名预览）
  - 分块渲染（按 HTML 字符长度限制）

```mermaid
sequenceDiagram
participant Outbound as "出站发送"
participant Format as "格式化"
participant Send as "发送"
participant API as "Telegram API"
Outbound->>Format : "渲染 Markdown/HTML"
Format-->>Outbound : "HTML 文本/分块"
Outbound->>Send : "发送文本/媒体/投票/反应"
Send->>API : "调用 Bot API"
API-->>Send : "返回消息 ID/状态"
Send-->>Outbound : "记录活动/缓存"
```

图表来源
- [src/telegram/send.ts](file://src/telegram/send.ts#L482-L800)
- [src/telegram/format.ts](file://src/telegram/format.ts#L231-L372)

章节来源
- [src/telegram/send.ts](file://src/telegram/send.ts#L482-L800)
- [src/telegram/format.ts](file://src/telegram/format.ts#L1-L372)

### Webhook 服务
- 本地监听
  - 默认路径与健康检查路径、端口与主机绑定
  - 请求体大小限制、读取超时
- 安全与校验
  - 必须配置 webhookSecret；校验 X-Telegram-Bot-API-Secret-Token 头
- 与 Bot 集成
  - 初始化 Bot（getMe）、注册 webhookCallback、设置 allowed_updates
  - 可选证书文件上传
- 生命周期
  - 关闭时删除 webhook、关闭服务器、停止 Bot

```mermaid
sequenceDiagram
participant User as "用户"
participant Server as "HTTP 服务器"
participant Handler as "webhookCallback"
participant Bot as "grammy Bot"
participant API as "Telegram API"
User->>Server : "POST /path"
Server->>Handler : "转发 JSON 更新"
Handler->>Bot : "处理更新"
Bot->>API : "调用 API受速率限制"
API-->>Bot : "响应"
Handler-->>Server : "200 OK"
User->>Server : "GET /healthz"
Server-->>User : "ok"
```

图表来源
- [src/telegram/webhook.ts](file://src/telegram/webhook.ts#L77-L285)

章节来源
- [src/telegram/webhook.ts](file://src/telegram/webhook.ts#L77-L285)

### 账户与令牌管理
- 多账户解析
  - 合并通道级与账户级配置，避免多账户场景下的组策略继承问题
  - 默认账户回退策略与显式设置提示
- 令牌来源
  - 环境变量（仅默认账户）、tokenFile、配置项；重复令牌检测与报错
- 运行时清理
  - 注销账户时清理 botToken 字段并写回配置

```mermaid
flowchart TD
A["解析账户配置"] --> B{"是否指定账户?"}
B -- 否 --> C["回退默认账户/绑定账户"]
B -- 是 --> D["合并通道/账户配置"]
C --> E["解析令牌来源env/tokenFile/config"]
D --> E
E --> F{"重复令牌?"}
F -- 是 --> G["抛出错误/提示"]
F -- 否 --> H["返回已解析账户"]
```

图表来源
- [src/telegram/accounts.ts](file://src/telegram/accounts.ts#L166-L209)
- [extensions/telegram/src/channel.ts](file://extensions/telegram/src/channel.ts#L148-L177)

章节来源
- [src/telegram/accounts.ts](file://src/telegram/accounts.ts#L166-L209)
- [extensions/telegram/src/channel.ts](file://extensions/telegram/src/channel.ts#L148-L177)

### 网络与容错
- 自动 IPv4 回退
  - 在 Node 22 环境下，针对 IPv6 不可达导致的连接错误进行 IPv4 优先回退
- DNS 结果排序
  - 强制 IPv4 优先，降低双栈网络问题影响
- 全局调度器替换
  - 当存在非代理环境代理时，保留现有代理；否则替换为带 autoSelectFamily 的调度器
- Fetch 包装
  - 优先使用传入的 fetch，否则使用内部包装；在特定网络错误时触发 IPv4 回退

```mermaid
flowchart TD
S["开始"] --> W["应用网络工作区autoSelectFamily/DNS"]
W --> P{"是否传入 proxyFetch?"}
P -- 是 --> R["直接使用传入 fetch"]
P -- 否 --> L["包装 resolveFetch"]
L --> X{"请求是否失败且匹配回退规则?"}
X -- 是 --> Y["强制 IPv4 回退autoSelectFamily=false, DNS=ipv4first"]
Y --> Z["重试一次"]
X -- 否 --> T["返回结果"]
R --> T
Z --> T
```

图表来源
- [src/telegram/fetch.ts](file://src/telegram/fetch.ts#L177-L202)

章节来源
- [src/telegram/fetch.ts](file://src/telegram/fetch.ts#L1-L209)

## 依赖关系分析
- 插件层依赖核心实现层提供的运行时能力（发送、探测、审计、线程绑定等）
- Bot 依赖发送模块进行消息与媒体发送，依赖网络模块提供 fetch 包装
- 发送模块依赖格式化模块进行 Markdown→HTML 渲染与文件引用包裹
- Webhook 服务依赖 Bot 与网络模块，负责本地 HTTP 服务与 Telegram API 的 setWebhook

```mermaid
graph LR
EXT["插件层"] --> CORE["核心实现层"]
CORE --> BOT["bot.ts"]
CORE --> SEND["send.ts"]
CORE --> WEBHOOK["webhook.ts"]
CORE --> FETCH["fetch.ts"]
SEND --> FORMAT["format.ts"]
```

图表来源
- [extensions/telegram/src/channel.ts](file://extensions/telegram/src/channel.ts#L1-L558)
- [src/telegram/bot.ts](file://src/telegram/bot.ts#L1-L417)
- [src/telegram/send.ts](file://src/telegram/send.ts#L1-L800)
- [src/telegram/webhook.ts](file://src/telegram/webhook.ts#L1-L285)
- [src/telegram/fetch.ts](file://src/telegram/fetch.ts#L1-L209)
- [src/telegram/format.ts](file://src/telegram/format.ts#L1-L372)

章节来源
- [extensions/telegram/src/channel.ts](file://extensions/telegram/src/channel.ts#L1-L558)
- [src/telegram/bot.ts](file://src/telegram/bot.ts#L1-L417)
- [src/telegram/send.ts](file://src/telegram/send.ts#L1-L800)
- [src/telegram/webhook.ts](file://src/telegram/webhook.ts#L1-L285)
- [src/telegram/fetch.ts](file://src/telegram/fetch.ts#L1-L209)
- [src/telegram/format.ts](file://src/telegram/format.ts#L1-L372)

## 性能考量
- 速率限制
  - grammY 内置速率限制器，避免触发平台限流
- 去重与顺序化
  - 基于 update_id 与聊天键的顺序化，减少并发冲突与重复处理
- 超时与代理
  - 可配置 timeoutSeconds 与自定义 fetch，提升网络稳定性
- 分块与链接预览
  - 文本分块与 HTML 渲染减少单次调用体积；可禁用链接预览降低带宽
- IPv4 回退
  - 在双栈网络异常时自动切换，提高成功率

[本节为通用指导，无需列出具体文件来源]

## 故障排查指南
- Webhook 密钥错误
  - 必须设置 webhookSecret，校验头缺失或不匹配会导致 401
- 聊天未找到
  - 可能原因：未在群组/频道中启动机器人、迁移后 ID 变更、令牌错误
- 线程不存在
  - 移除 message_thread_id 后重试，或确认线程存在
- HTML 解析错误
  - 自动降级为纯文本发送
- 诊断日志
  - 启用诊断标志查看 HTTP 错误详情与 Webhook 处理耗时

章节来源
- [src/telegram/webhook.ts](file://src/telegram/webhook.ts#L97-L102)
- [src/telegram/send.ts](file://src/telegram/send.ts#L385-L396)
- [src/telegram/send.ts](file://src/telegram/send.ts#L398-L423)
- [src/telegram/send.ts](file://src/telegram/send.ts#L294-L315)

## 结论
OpenClaw 的 Telegram 集成以 grammY 为核心，提供了高可用的消息发送、Webhook 接收、格式化渲染与网络容错能力。通过插件化的通道适配器，实现了灵活的多账户、安全策略与状态管理。结合速率限制、去重与顺序化机制，可在复杂网络环境下稳定运行。

[本节为总结，无需列出具体文件来源]

## 附录

### 配置与令牌管理
- 令牌来源优先级
  - 默认账户：可使用环境变量（仅默认账户）
  - 指定账户：tokenFile 或配置项
  - 重复令牌检测：同一令牌不可同时被多个账户拥有
- 多账户注意事项
  - 账户级 groups 不再继承通道级 groups，避免跨账户影响
- 默认账户回退
  - 未显式设置时，优先绑定账户，其次 channels.telegram.defaultAccount，最后回退到默认账户

章节来源
- [extensions/telegram/src/channel.ts](file://extensions/telegram/src/channel.ts#L248-L256)
- [src/telegram/accounts.ts](file://src/telegram/accounts.ts#L108-L135)
- [src/telegram/accounts.ts](file://src/telegram/accounts.ts#L166-L209)

### 安全设置
- 白名单策略
  - allowFrom 与 groupPolicy 警告收集，确保仅允许受信来源
- Webhook 安全
  - 必须配置 webhookSecret，严格校验请求头
- 令牌清理
  - 注销账户时自动清理配置中的 botToken 字段

章节来源
- [extensions/telegram/src/channel.ts](file://extensions/telegram/src/channel.ts#L178-L218)
- [src/telegram/webhook.ts](file://src/telegram/webhook.ts#L97-L102)
- [extensions/telegram/src/channel.ts](file://extensions/telegram/src/channel.ts#L504-L555)

### 消息格式化选项
- 文本模式
  - 支持 Markdown 与 HTML；Markdown 将转换为 Telegram 风格 HTML
- 链接预览
  - 默认启用，可通过配置禁用
- Markdown 表格
  - 可配置表格渲染模式
- 文件引用包裹
  - 防止 Telegram 生成域名预览

章节来源
- [src/telegram/format.ts](file://src/telegram/format.ts#L231-L242)
- [src/telegram/send.ts](file://src/telegram/send.ts#L522-L532)
- [src/telegram/format.ts](file://src/telegram/format.ts#L179-L229)

### 实际使用示例
- 发送文本
  - 调用发送函数，传入目标、文本、可选按钮与静默参数
- 发送媒体
  - 传入 mediaUrl，自动识别类型；GIF/图片/视频/音频/文档分别走对应 API
- 发送投票
  - 传入标准化后的投票输入，受最大选项数限制
- 设置 Webhook
  - 指定路径、端口、密钥与健康检查路径，自动 setWebhook 并启动本地服务

章节来源
- [src/telegram/send.ts](file://src/telegram/send.ts#L482-L778)
- [src/telegram/webhook.ts](file://src/telegram/webhook.ts#L77-L285)

### grammY 集成说明
- 选择 grammY 的原因
  - TypeScript 友好、内置长轮询/回调、中间件、错误处理与速率限制
  - 媒体处理简化、支持所有 Bot API 方法、可扩展（代理、会话中间件、类型安全上下文）

章节来源
- [docs/zh-CN/channels/grammy.md](file://docs/zh-CN/channels/grammy.md#L1-L21)