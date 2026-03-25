# Discord 集成

<cite>
**本文引用的文件**
- [extensions/discord/index.ts](file://extensions/discord/index.ts)
- [extensions/discord/src/channel.ts](file://extensions/discord/src/channel.ts)
- [src/discord/monitor.ts](file://src/discord/monitor.ts)
- [src/discord/monitor/provider.ts](file://src/discord/monitor/provider.ts)
- [src/discord/monitor/message-handler.ts](file://src/discord/monitor/message-handler.ts)
- [src/discord/send.ts](file://src/discord/send.ts)
- [src/discord/send.outbound.ts](file://src/discord/send.outbound.ts)
- [src/discord/api.ts](file://src/discord/api.ts)
- [src/discord/client.ts](file://src/discord/client.ts)
- [src/discord/accounts.ts](file://src/discord/accounts.ts)
- [src/discord/token.ts](file://src/discord/token.ts)
- [src/discord/send.types.ts](file://src/discord/send.types.ts)
- [src/discord/send.emojis-stickers.ts](file://src/discord/send.emojis-stickers.ts)
- [src/discord/send.permissions.ts](file://src/discord/send.permissions.ts)
- [src/discord/send.shared.ts](file://src/discord/send.shared.ts)
- [src/channels/plugins/actions/discord/handle-action.guild-admin.ts](file://src/channels/plugins/actions/discord/handle-action.guild-admin.ts)
- [src/agents/tools/discord-actions-guild.ts](file://src/agents/tools/discord-actions-guild.ts)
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
本文件系统性阐述 OpenClaw 中的 Discord 集成方案，覆盖以下方面：
- 使用 Discord Bot API 与 WebSocket 网关进行消息收发、频道与线程管理、权限检查与错误处理
- 支持服务器（群组）、频道、私聊（DM）的消息路由与处理
- Discord 特有功能：嵌入消息（embeds）、文件/媒体上传、贴纸、语音消息、表情包与表情上传、反应（reactions）
- 机器人令牌配置、环境变量注入、多账户管理
- OAuth2 与权限设置的配置指引（基于仓库内现有能力）
- 常见问题定位与解决建议

## 项目结构
OpenClaw 将 Discord 集成拆分为“插件层”和“核心实现层”两部分：
- 插件层：负责将 Discord 作为通道注册到系统，暴露配置、安全策略、目录解析、出站发送等能力
- 核心实现层：负责 WebSocket 网关监听、消息预检与入站工作流、REST API 调用、权限校验、错误重试与退避

```mermaid
graph TB
subgraph "插件层"
EIndex["extensions/discord/index.ts"]
EChannel["extensions/discord/src/channel.ts"]
end
subgraph "核心实现层"
MProvider["src/discord/monitor/provider.ts"]
MHandler["src/discord/monitor/message-handler.ts"]
SOutbound["src/discord/send.outbound.ts"]
SShared["src/discord/send.shared.ts"]
STypes["src/discord/send.types.ts"]
SPerms["src/discord/send.permissions.ts"]
SEmoji["src/discord/send.emojis-stickers.ts"]
Api["src/discord/api.ts"]
Client["src/discord/client.ts"]
Token["src/discord/token.ts"]
Accounts["src/discord/accounts.ts"]
end
EIndex --> EChannel
EChannel --> MProvider
EChannel --> SOutbound
MProvider --> MHandler
SOutbound --> SShared
SShared --> STypes
SOutbound --> SPerms
SOutbound --> SEmoji
SOutbound --> Api
Client --> Api
Token --> Accounts
```

图表来源
- [extensions/discord/index.ts](file://extensions/discord/index.ts#L1-L20)
- [extensions/discord/src/channel.ts](file://extensions/discord/src/channel.ts#L1-L463)
- [src/discord/monitor/provider.ts](file://src/discord/monitor/provider.ts#L1-L804)
- [src/discord/monitor/message-handler.ts](file://src/discord/monitor/message-handler.ts#L1-L187)
- [src/discord/send.outbound.ts](file://src/discord/send.outbound.ts#L1-L578)
- [src/discord/send.shared.ts](file://src/discord/send.shared.ts#L1-L225)
- [src/discord/send.types.ts](file://src/discord/send.types.ts#L1-L177)
- [src/discord/send.permissions.ts](file://src/discord/send.permissions.ts#L1-L200)
- [src/discord/send.emojis-stickers.ts](file://src/discord/send.emojis-stickers.ts#L1-L31)
- [src/discord/api.ts](file://src/discord/api.ts#L1-L137)
- [src/discord/client.ts](file://src/discord/client.ts#L1-L61)
- [src/discord/token.ts](file://src/discord/token.ts#L1-L72)
- [src/discord/accounts.ts](file://src/discord/accounts.ts#L1-L76)

章节来源
- [extensions/discord/index.ts](file://extensions/discord/index.ts#L1-L20)
- [extensions/discord/src/channel.ts](file://extensions/discord/src/channel.ts#L1-L463)

## 核心组件
- 插件注册与能力声明：定义支持的聊天类型（直接、频道、线程）、投票、反应、媒体、原生命令、线程、流式输出等
- 出站发送：文本、媒体、贴纸、投票、Webhook、语音消息；自动处理论坛/媒体频道的特殊行为
- 入站处理：消息预检、去抖、入站工作队列、线程绑定、提及清理、Markdown 表格渲染
- 权限与安全：令牌解析、权限探测、缺失权限错误、DM 安全策略、允许列表与组策略
- REST 与网关：统一 API 错误格式化、重试策略、WebSocket 生命周期、原生命令部署、语音消息

章节来源
- [extensions/discord/src/channel.ts](file://extensions/discord/src/channel.ts#L74-L462)
- [src/discord/send.outbound.ts](file://src/discord/send.outbound.ts#L132-L317)
- [src/discord/monitor/message-handler.ts](file://src/discord/monitor/message-handler.ts#L33-L186)
- [src/discord/send.permissions.ts](file://src/discord/send.permissions.ts#L1-L200)
- [src/discord/api.ts](file://src/discord/api.ts#L96-L136)

## 架构总览
下图展示从“插件入口”到“网关监听与消息处理”的端到端流程。

```mermaid
sequenceDiagram
participant Plugin as "插件 : channel.ts"
participant Provider as "监控器 : provider.ts"
participant Carbon as "Carbon 客户端"
participant GW as "Discord 网关"
participant Worker as "入站工作队列"
participant Handler as "消息处理器"
Plugin->>Provider : 注册并启动账户监控
Provider->>Carbon : 创建客户端(令牌/应用ID/事件队列)
Carbon->>GW : 建立连接(部署原生命令/组件/模态)
GW-->>Carbon : 推送消息/反应/线程更新
Carbon->>Handler : 触发监听回调
Handler->>Worker : 入站消息去抖/聚合
Worker->>Worker : 预检(允许列表/组策略/提及清理)
Worker-->>Plugin : 分派到会话/技能/工具
```

图表来源
- [extensions/discord/src/channel.ts](file://extensions/discord/src/channel.ts#L416-L462)
- [src/discord/monitor/provider.ts](file://src/discord/monitor/provider.ts#L289-L780)
- [src/discord/monitor/message-handler.ts](file://src/discord/monitor/message-handler.ts#L33-L186)

## 详细组件分析

### 插件入口与能力声明
- 注册 Discord 为通道插件，暴露 onboarding、配对通知、能力清单（chatTypes、polls、reactions、threads、media、nativeCommands）、流式输出策略
- 配置模式：支持按账户配置令牌、默认账户名、分组策略、DM 策略、线程绑定策略、代理与重试配置
- 安全策略：构建账户级 DM 策略、收集未配置路由的警告、要求显式允许列表以避免开放路由

章节来源
- [extensions/discord/index.ts](file://extensions/discord/index.ts#L1-L20)
- [extensions/discord/src/channel.ts](file://extensions/discord/src/channel.ts#L74-L190)
- [extensions/discord/src/channel.ts](file://extensions/discord/src/channel.ts#L115-L157)

### WebSocket 监控与生命周期
- 解析应用 ID、命令规格（原生命令/插件命令）、线程绑定管理、语音管理器、自动状态更新
- 部署原生命令、注册监听器（消息、反应、线程更新、可选 Presence），并处理早期网关错误
- 生命周期管理：连接建立、断开、错误分类（禁用意图、会话过期等）、健康探针与 ACP 绑定清理

章节来源
- [src/discord/monitor/provider.ts](file://src/discord/monitor/provider.ts#L289-L780)

### 消息入站处理流水线
- 去抖策略：按作者+频道键聚合短时间内的连续消息，减少重复处理
- 预检阶段：允许列表匹配、组策略评估、提及清理、Markdown 表格渲染、静默标志处理
- 工作队列：异步执行，支持超时控制与中止信号
- 自身消息过滤：在进入队列前剔除机器人自身消息，避免累积延迟

```mermaid
flowchart TD
Start(["收到消息事件"]) --> SelfFilter["过滤机器人自身消息"]
SelfFilter --> Debounce["入站去抖/聚合"]
Debounce --> Preflight["预检: 允许列表/组策略/提及清理"]
Preflight --> Queue["入站工作队列"]
Queue --> Process["处理: 会话/技能/工具"]
Process --> End(["完成"])
```

图表来源
- [src/discord/monitor/message-handler.ts](file://src/discord/monitor/message-handler.ts#L162-L186)

章节来源
- [src/discord/monitor/message-handler.ts](file://src/discord/monitor/message-handler.ts#L33-L186)

### 出站发送与媒体处理
- 文本发送：Markdown 表格转换、提及重写、组件/嵌入解析、分片策略、静默标志
- 媒体发送：本地/远程媒体加载、大小限制、分片与回复引用
- 特殊频道：论坛/媒体频道自动创建主题并作为帖子发布
- Webhook 发送：支持用户名头像、回复引用、线程 ID
- 语音消息：音频转码（OGG/Opus）、元数据提取、波形可视化
- 错误建模：统一发送错误类型，包含缺失权限、DM 阻塞等语义

```mermaid
sequenceDiagram
participant Out as "出站发送 : send.outbound.ts"
participant Shared as "共享逻辑 : send.shared.ts"
participant REST as "REST 客户端"
participant API as "Discord API"
participant Media as "媒体处理"
Out->>Shared : 解析目标/渠道类型/组件/嵌入
Shared->>REST : 发送文本/媒体请求
REST->>API : POST /channels/{id}/messages
API-->>REST : 返回消息ID/频道ID
REST-->>Out : 结果封装
Out->>Media : 若为语音消息则转码并发送
```

图表来源
- [src/discord/send.outbound.ts](file://src/discord/send.outbound.ts#L132-L317)
- [src/discord/send.shared.ts](file://src/discord/send.shared.ts#L1-L225)

章节来源
- [src/discord/send.outbound.ts](file://src/discord/send.outbound.ts#L132-L578)
- [src/discord/send.types.ts](file://src/discord/send.types.ts#L5-L21)

### 权限与安全
- 权限探测：按频道/线程/DM 检查 ViewChannel、SendMessages、SendMessagesInThreads、AttachFiles 等
- 缺失权限错误：构造带 kind 与缺失权限列表的错误对象，便于上层提示
- DM 安全策略：基于账户配置构建允许列表，支持配对批准通知
- 组策略：运行时组策略回退与警告，确保明确的路由白名单

章节来源
- [src/discord/send.shared.ts](file://src/discord/send.shared.ts#L195-L225)
- [extensions/discord/src/channel.ts](file://extensions/discord/src/channel.ts#L115-L157)

### Discord 特有功能
- 嵌入消息：通过 send.shared 的嵌入解析函数生成 payload
- 文件/媒体上传：支持本地路径与远程 URL，受最大大小限制
- 贴纸：标准化贴纸 ID 并发送
- 语音消息：OGG/Opus 转码与波形元数据
- 表情包与表情：列出服务器表情、上传 PNG/JPG/GIF，可指定角色限制
- 反应：列出/添加/移除反应，支持批量用户摘要

章节来源
- [src/discord/send.outbound.ts](file://src/discord/send.outbound.ts#L417-L441)
- [src/discord/send.outbound.ts](file://src/discord/send.outbound.ts#L508-L577)
- [src/discord/send.emojis-stickers.ts](file://src/discord/send.emojis-stickers.ts#L1-L31)
- [src/discord/send.reactions.ts](file://src/discord/send.reactions.ts#L1-L200)

### 服务器管理与角色权限
- 角色信息查询、表情列表、表情上传、贴纸上传、频道操作（创建/编辑/移动/权限）
- 管理类动作可通过工具或插件动作接口调用，支持按账户启用/禁用

章节来源
- [src/agents/tools/discord-actions-guild.ts](file://src/agents/tools/discord-actions-guild.ts#L95-L178)
- [src/channels/plugins/actions/discord/handle-action.guild-admin.ts](file://src/channels/plugins/actions/discord/handle-action.guild-admin.ts#L40-L81)

### 机器人令牌与配置
- 令牌来源优先级：账户级配置 > 通用配置 > 环境变量（仅默认账户）
- 令牌规范化：去除 “Bot ” 前缀
- 多账户：按账户 ID 合并配置，支持默认账户切换

章节来源
- [src/discord/token.ts](file://src/discord/token.ts#L20-L71)
- [src/discord/accounts.ts](file://src/discord/accounts.ts#L51-L76)

### OAuth2 与权限设置
- 本仓库未提供 OAuth2 登录流程或授权页面实现；令牌配置以 Bot 令牌为主
- 建议在 Discord 开发门户中：
  - 为应用启用所需“特权网关意图”（如消息内容意图）
  - 在服务器中为机器人分配相应角色与权限
  - 使用“应用安装链接”进行授权安装

（本节为通用实践说明，不直接分析具体源码）

## 依赖关系分析
- 插件层依赖核心实现层提供的 REST 客户端、权限检查、消息处理与发送能力
- 核心实现层依赖 Carbon 客户端库进行网关连接、命令部署与交互组件
- API 层统一处理 Discord API 错误、重试与退避策略

```mermaid
graph LR
Plugin["插件: channel.ts"] --> Provider["监控: provider.ts"]
Provider --> Carbon["@buape/carbon 客户端"]
Provider --> Handler["消息处理器"]
Handler --> Outbound["出站发送: send.outbound.ts"]
Outbound --> Shared["共享: send.shared.ts"]
Shared --> Types["类型: send.types.ts"]
Outbound --> Perms["权限: send.permissions.ts"]
Outbound --> Emoji["表情: send.emojis-stickers.ts"]
Outbound --> API["API: api.ts"]
Client["客户端: client.ts"] --> API
Token["令牌: token.ts"] --> Accounts["账户: accounts.ts"]
```

图表来源
- [extensions/discord/src/channel.ts](file://extensions/discord/src/channel.ts#L1-L463)
- [src/discord/monitor/provider.ts](file://src/discord/monitor/provider.ts#L1-L804)
- [src/discord/send.outbound.ts](file://src/discord/send.outbound.ts#L1-L578)
- [src/discord/send.shared.ts](file://src/discord/send.shared.ts#L1-L225)
- [src/discord/send.types.ts](file://src/discord/send.types.ts#L1-L177)
- [src/discord/send.permissions.ts](file://src/discord/send.permissions.ts#L1-L200)
- [src/discord/send.emojis-stickers.ts](file://src/discord/send.emojis-stickers.ts#L1-L31)
- [src/discord/api.ts](file://src/discord/api.ts#L1-L137)
- [src/discord/client.ts](file://src/discord/client.ts#L1-L61)
- [src/discord/token.ts](file://src/discord/token.ts#L1-L72)
- [src/discord/accounts.ts](file://src/discord/accounts.ts#L1-L76)

## 性能考量
- 入站去抖：减少高频消息对会话/技能处理的压力
- 分片与分页：文本分片、媒体分片、线程列表分页查询
- 重试与退避：统一的 API 重试策略，尊重 429 Retry-After
- 事件队列超时：可调的监听器超时，平衡 Discord 正常化与处理时间
- 语音消息：本地转码与临时文件清理，避免磁盘与 CPU 泄漏

（本节为通用指导，不直接分析具体源码）

## 故障排查指南
- 缺少权限
  - 现象：发送失败并返回缺失权限错误
  - 处理：检查频道/线程/DM 的 ViewChannel、SendMessages、SendMessagesInThreads、AttachFiles 等权限
  - 参考
    - [src/discord/send.shared.ts](file://src/discord/send.shared.ts#L195-L225)
- 消息内容意图未启用
  - 现象：在未启用消息内容意图时可能无法响应普通消息
  - 处理：在 Discord 开发门户开启“消息内容意图”，或改为需要提及触发
  - 参考
    - [src/discord/monitor/provider.ts](file://src/discord/monitor/provider.ts#L434-L443)
- 429 限流
  - 现象：Discord API 返回 429
  - 处理：遵循 Retry-After 或等待后重试
  - 参考
    - [src/discord/api.ts](file://src/discord/api.ts#L130-L136)
- 令牌无效或缺失
  - 现象：启动时报错缺少令牌
  - 处理：确认账户令牌配置或默认账户环境变量
  - 参考
    - [src/discord/token.ts](file://src/discord/token.ts#L20-L71)
    - [src/discord/accounts.ts](file://src/discord/accounts.ts#L51-L76)
- 表情/贴纸上传失败
  - 现象：上传类型不被支持或超出大小限制
  - 处理：检查文件类型与大小限制
  - 参考
    - [src/discord/send.emojis-stickers.ts](file://src/discord/send.emojis-stickers.ts#L12-L31)
    - [src/discord/send.types.ts](file://src/discord/send.types.ts#L23-L24)

章节来源
- [src/discord/send.shared.ts](file://src/discord/send.shared.ts#L195-L225)
- [src/discord/monitor/provider.ts](file://src/discord/monitor/provider.ts#L434-L443)
- [src/discord/api.ts](file://src/discord/api.ts#L130-L136)
- [src/discord/token.ts](file://src/discord/token.ts#L20-L71)
- [src/discord/accounts.ts](file://src/discord/accounts.ts#L51-L76)
- [src/discord/send.emojis-stickers.ts](file://src/discord/send.emojis-stickers.ts#L12-L31)
- [src/discord/send.types.ts](file://src/discord/send.types.ts#L23-L24)

## 结论
OpenClaw 的 Discord 集成以插件化方式将 Discord 作为通道接入，结合 Carbon 网关与统一的 REST 客户端，实现了从消息收发、权限检查到服务器管理的完整链路。其特性包括：
- 全面支持服务器、频道、私聊与线程
- 丰富的 Discord 特性：嵌入、媒体、贴纸、语音消息、表情包与反应
- 安全与合规：允许列表、组策略、DM 安全策略、权限探测
- 可靠性：统一 API 错误与重试、生命周期管理、健康探针与 ACP 绑定清理

## 附录

### 服务器、频道、私聊支持情况
- 服务器（群组）：通过允许列表与组策略控制路由范围
- 频道：支持普通频道与论坛/媒体频道的差异化处理
- 私聊（DM）：支持 DM 安全策略与配对批准通知

章节来源
- [extensions/discord/src/channel.ts](file://extensions/discord/src/channel.ts#L90-L97)
- [src/discord/send.outbound.ts](file://src/discord/send.outbound.ts#L160-L268)

### 频道路由与消息处理
- 路由：支持按账户配置的默认路由与动态解析
- 处理：去抖/聚合、预检、工作队列、会话/技能/工具分派

章节来源
- [extensions/discord/src/channel.ts](file://extensions/discord/src/channel.ts#L190-L229)
- [src/discord/monitor/message-handler.ts](file://src/discord/monitor/message-handler.ts#L52-L156)

### 机器人令牌配置与多账户
- 令牌来源：账户配置 > 通用配置 > 环境变量（默认账户）
- 多账户：按账户 ID 合并配置，支持默认账户切换

章节来源
- [src/discord/token.ts](file://src/discord/token.ts#L20-L71)
- [src/discord/accounts.ts](file://src/discord/accounts.ts#L51-L76)

### OAuth2 与权限设置（实践指引）
- 在 Discord 开发门户中为应用启用所需“特权网关意图”
- 为机器人分配角色与权限
- 使用“应用安装链接”进行授权安装

（本节为通用实践说明，不直接分析具体源码）