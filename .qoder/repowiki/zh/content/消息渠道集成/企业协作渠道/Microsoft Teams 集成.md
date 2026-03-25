# Microsoft Teams 集成

<cite>
**本文档引用的文件**
- [extensions/msteams/index.ts](file://extensions/msteams/index.ts)
- [extensions/msteams/package.json](file://extensions/msteams/package.json)
- [extensions/msteams/src/index.ts](file://extensions/msteams/src/index.ts)
- [extensions/msteams/src/channel.ts](file://extensions/msteams/src/channel.ts)
- [extensions/msteams/src/runtime.ts](file://extensions/msteams/src/runtime.ts)
- [extensions/msteams/src/send.ts](file://extensions/msteams/src/send.ts)
- [extensions/msteams/src/token.ts](file://extensions/msteams/src/token.ts)
- [extensions/msteams/src/monitor.ts](file://extensions/msteams/src/monitor.ts)
- [extensions/msteams/src/inbound.ts](file://extensions/msteams/src/inbound.ts)
- [extensions/msteams/src/outbound.ts](file://extensions/msteams/src/outbound.ts)
- [extensions/msteams/src/graph.ts](file://extensions/msteams/src/graph.ts)
- [extensions/msteams/src/messenger.ts](file://extensions/msteams/src/messenger.ts)
- [extensions/msteams/src/attachments.ts](file://extensions/msteams/src/attachments.ts)
- [extensions/msteams/src/sdk.ts](file://extensions/msteams/src/sdk.ts)
- [docs/channels/msteams.md](file://docs/channels/msteams.md)
</cite>

## 目录
1. [简介](#简介)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖关系分析](#依赖关系分析)
7. [性能考虑](#性能考虑)
8. [故障排除指南](#故障排除指南)
9. [结论](#结论)
10. [附录](#附录)

## 简介
本文件面向在 OpenClaw 中集成 Microsoft Teams 的工程师与运维人员，系统性阐述 Teams 与 OpenClaw 的集成架构与实现细节，覆盖 OAuth 认证流程、Webhook 配置、实时消息处理、团队权限管理、频道路由、消息格式转换、文件上传与分享、机器人权限与合规要求等主题。同时提供 API 使用示例、错误处理策略与性能优化建议，并补充多租户支持、审计日志与安全最佳实践。

## 项目结构
OpenClaw 将 Teams 集成作为独立插件实现，位于 extensions/msteams 目录，采用“插件化 + 通道适配器”的设计：
- 插件入口：负责注册通道、设置运行时、导出能力接口
- 通道适配器：封装 Teams Bot Framework SDK、消息收发、轮询与状态探测
- 运行时：统一存储与访问插件运行时上下文（日志、文本处理、配置）
- 发送模块：负责消息分片、媒体处理、文件上传与分享、投票卡片发送
- 接收模块：解析入站活动、提及识别、会话引用存储
- 图形 API：基于 Graph 的用户/团队/频道解析与媒体下载
- SDK 封装：加载并配置 Bot Framework SDK 与认证

```mermaid
graph TB
subgraph "插件层"
IDX["插件入口<br/>extensions/msteams/index.ts"]
SRCIDX["内部导出索引<br/>extensions/msteams/src/index.ts"]
end
subgraph "通道适配器"
CH["通道插件定义<br/>extensions/msteams/src/channel.ts"]
MON["Webhook 监听器<br/>extensions/msteams/src/monitor.ts"]
MSG["消息适配器/发送器<br/>extensions/msteams/src/messenger.ts"]
end
subgraph "运行时与工具"
RUN["运行时存储<br/>extensions/msteams/src/runtime.ts"]
TOK["凭据解析<br/>extensions/msteams/src/token.ts"]
SDK["SDK 加载/适配器创建<br/>extensions/msteams/src/sdk.ts"]
ATT["附件工具集<br/>extensions/msteams/src/attachments.ts"]
GR["Graph 工具<br/>extensions/msteams/src/graph.ts"]
end
subgraph "文档与配置"
DOC["配置与能力说明<br/>docs/channels/msteams.md"]
PKG["插件元数据/安装信息<br/>extensions/msteams/package.json"]
end
IDX --> CH
SRCIDX --> MON
SRCIDX --> MSG
CH --> MON
CH --> MSG
MON --> SDK
MSG --> SDK
MON --> TOK
MSG --> TOK
MON --> RUN
MSG --> RUN
CH --> ATT
MSG --> ATT
CH --> GR
MSG --> GR
DOC -.-> CH
PKG -.-> IDX
```

**图表来源**
- [extensions/msteams/index.ts](file://extensions/msteams/index.ts#L1-L18)
- [extensions/msteams/src/index.ts](file://extensions/msteams/src/index.ts#L1-L5)
- [extensions/msteams/src/channel.ts](file://extensions/msteams/src/channel.ts#L52-L455)
- [extensions/msteams/src/monitor.ts](file://extensions/msteams/src/monitor.ts#L65-L346)
- [extensions/msteams/src/messenger.ts](file://extensions/msteams/src/messenger.ts#L384-L525)
- [extensions/msteams/src/runtime.ts](file://extensions/msteams/src/runtime.ts#L1-L7)
- [extensions/msteams/src/token.ts](file://extensions/msteams/src/token.ts#L22-L41)
- [extensions/msteams/src/sdk.ts](file://extensions/msteams/src/sdk.ts#L29-L34)
- [extensions/msteams/src/attachments.ts](file://extensions/msteams/src/attachments.ts#L1-L19)
- [extensions/msteams/src/graph.ts](file://extensions/msteams/src/graph.ts#L52-L82)
- [docs/channels/msteams.md](file://docs/channels/msteams.md#L1-L777)
- [extensions/msteams/package.json](file://extensions/msteams/package.json#L1-L38)

**章节来源**
- [extensions/msteams/index.ts](file://extensions/msteams/index.ts#L1-L18)
- [extensions/msteams/src/index.ts](file://extensions/msteams/src/index.ts#L1-L5)
- [extensions/msteams/src/channel.ts](file://extensions/msteams/src/channel.ts#L52-L455)
- [extensions/msteams/src/monitor.ts](file://extensions/msteams/src/monitor.ts#L65-L346)
- [extensions/msteams/src/messenger.ts](file://extensions/msteams/src/messenger.ts#L384-L525)
- [extensions/msteams/src/runtime.ts](file://extensions/msteams/src/runtime.ts#L1-L7)
- [extensions/msteams/src/token.ts](file://extensions/msteams/src/token.ts#L22-L41)
- [extensions/msteams/src/sdk.ts](file://extensions/msteams/src/sdk.ts#L29-L34)
- [extensions/msteams/src/attachments.ts](file://extensions/msteams/src/attachments.ts#L1-L19)
- [extensions/msteams/src/graph.ts](file://extensions/msteams/src/graph.ts#L52-L82)
- [docs/channels/msteams.md](file://docs/channels/msteams.md#L1-L777)
- [extensions/msteams/package.json](file://extensions/msteams/package.json#L1-L38)

## 核心组件
- 插件入口与注册
  - 负责设置运行时、注册通道、导出监控与工具函数
  - 参考路径：[extensions/msteams/index.ts](file://extensions/msteams/index.ts#L1-L18)
- 通道插件定义
  - 定义通道元数据、能力、配额、目标解析、目录查询、动作处理、状态探测与网关启动
  - 参考路径：[extensions/msteams/src/channel.ts](file://extensions/msteams/src/channel.ts#L52-L455)
- Webhook 监听与认证
  - 基于 Bot Framework SDK 创建 CloudAdapter，配置 JWT 授权中间件，监听 /api/messages 或自定义路径
  - 参考路径：[extensions/msteams/src/monitor.ts](file://extensions/msteams/src/monitor.ts#L250-L301)
- 消息适配器与发送器
  - 渲染回复内容、构建 Activity、处理重试、提及解析、媒体内联/拆分模式、文件上传与分享
  - 参考路径：[extensions/msteams/src/messenger.ts](file://extensions/msteams/src/messenger.ts#L202-L525)
- 凭据解析与 SDK 配置
  - 解析 appId/appPassword/tenantId，构建认证配置并创建适配器
  - 参考路径：[extensions/msteams/src/token.ts](file://extensions/msteams/src/token.ts#L22-L41)，[extensions/msteams/src/sdk.ts](file://extensions/msteams/src/sdk.ts#L11-L34)
- 发送模块
  - 文本/媒体/投票/卡片发送；文件上传至 SharePoint/OneDrive；生成文件卡片
  - 参考路径：[extensions/msteams/src/send.ts](file://extensions/msteams/src/send.ts#L94-L510)
- 运行时与工具
  - 运行时存储、Graph 查询、附件工具集
  - 参考路径：[extensions/msteams/src/runtime.ts](file://extensions/msteams/src/runtime.ts#L1-L7)，[extensions/msteams/src/graph.ts](file://extensions/msteams/src/graph.ts#L52-L82)，[extensions/msteams/src/attachments.ts](file://extensions/msteams/src/attachments.ts#L1-L19)

**章节来源**
- [extensions/msteams/index.ts](file://extensions/msteams/index.ts#L1-L18)
- [extensions/msteams/src/channel.ts](file://extensions/msteams/src/channel.ts#L52-L455)
- [extensions/msteams/src/monitor.ts](file://extensions/msteams/src/monitor.ts#L250-L301)
- [extensions/msteams/src/messenger.ts](file://extensions/msteams/src/messenger.ts#L202-L525)
- [extensions/msteams/src/token.ts](file://extensions/msteams/src/token.ts#L22-L41)
- [extensions/msteams/src/sdk.ts](file://extensions/msteams/src/sdk.ts#L11-L34)
- [extensions/msteams/src/send.ts](file://extensions/msteams/src/send.ts#L94-L510)
- [extensions/msteams/src/runtime.ts](file://extensions/msteams/src/runtime.ts#L1-L7)
- [extensions/msteams/src/graph.ts](file://extensions/msteams/src/graph.ts#L52-L82)
- [extensions/msteams/src/attachments.ts](file://extensions/msteams/src/attachments.ts#L1-L19)

## 架构总览
下图展示从 Teams Webhook 到 OpenClaw 处理再到 Bot Framework SDK 的完整链路，以及文件上传与 Graph 集成的关键节点。

```mermaid
sequenceDiagram
participant Teams as "Microsoft Teams"
participant BF as "Bot Framework SDK"
participant Mon as "Webhook 监听器<br/>monitor.ts"
participant Chan as "通道适配器<br/>channel.ts"
participant Msg as "消息适配器<br/>messenger.ts"
participant Tok as "凭据/令牌<br/>token.ts/sdk.ts"
participant Graph as "Graph API<br/>graph.ts"
Teams->>Mon : "POST /api/messages 或自定义路径"
Mon->>BF : "authorizeJWT + CloudAdapter.process"
BF-->>Mon : "Activity 上下文"
Mon->>Chan : "路由到通道处理器"
Chan->>Tok : "解析凭据/获取令牌"
Chan->>Msg : "渲染回复/构建 Activity"
alt "需要上传文件"
Msg->>Graph : "上传到 SharePoint/OneDrive"
Graph-->>Msg : "返回文件项/分享链接"
end
Msg->>BF : "continueConversation 发送"
BF-->>Teams : "回执/消息/卡片"
```

**图表来源**
- [extensions/msteams/src/monitor.ts](file://extensions/msteams/src/monitor.ts#L282-L301)
- [extensions/msteams/src/messenger.ts](file://extensions/msteams/src/messenger.ts#L384-L525)
- [extensions/msteams/src/token.ts](file://extensions/msteams/src/token.ts#L22-L41)
- [extensions/msteams/src/sdk.ts](file://extensions/msteams/src/sdk.ts#L29-L34)
- [extensions/msteams/src/graph.ts](file://extensions/msteams/src/graph.ts#L52-L82)

## 详细组件分析

### OAuth 与认证流程
- 凭据解析
  - 支持配置文件与环境变量两种方式，优先使用配置值
  - 参考路径：[extensions/msteams/src/token.ts](file://extensions/msteams/src/token.ts#L22-L41)
- SDK 与适配器
  - 动态加载 @microsoft/agents-hosting，构建认证配置并创建 CloudAdapter
  - 参考路径：[extensions/msteams/src/sdk.ts](file://extensions/msteams/src/sdk.ts#L29-L34)
- Webhook 授权
  - Express 中间件 authorizeJWT 对请求进行签名验证
  - 参考路径：[extensions/msteams/src/monitor.ts](file://extensions/msteams/src/monitor.ts#L280-L280)

```mermaid
flowchart TD
Start(["开始"]) --> LoadSDK["动态加载 SDK"]
LoadSDK --> BuildAuth["构建认证配置"]
BuildAuth --> CreateAdapter["创建 CloudAdapter"]
CreateAdapter --> JWT["JWT 授权中间件"]
JWT --> Listen["监听 /api/messages 或自定义路径"]
Listen --> End(["结束"])
```

**图表来源**
- [extensions/msteams/src/sdk.ts](file://extensions/msteams/src/sdk.ts#L7-L34)
- [extensions/msteams/src/monitor.ts](file://extensions/msteams/src/monitor.ts#L280-L301)

**章节来源**
- [extensions/msteams/src/token.ts](file://extensions/msteams/src/token.ts#L22-L41)
- [extensions/msteams/src/sdk.ts](file://extensions/msteams/src/sdk.ts#L29-L34)
- [extensions/msteams/src/monitor.ts](file://extensions/msteams/src/monitor.ts#L280-L301)

### Webhook 配置与实时消息处理
- 路径与端口
  - 默认路径为 /api/messages，可配置自定义路径；同时保留标准路径以兼容测试
  - 参考路径：[extensions/msteams/src/monitor.ts](file://extensions/msteams/src/monitor.ts#L282-L296)
- 超时与错误处理
  - 设置连接空闲、请求、头部超时；捕获并记录错误
  - 参考路径：[extensions/msteams/src/monitor.ts](file://extensions/msteams/src/monitor.ts#L39-L63)
- 入站活动解析
  - 提取会话 ID、消息 ID、时间戳、提及标记清理
  - 参考路径：[extensions/msteams/src/inbound.ts](file://extensions/msteams/src/inbound.ts#L9-L49)

```mermaid
sequenceDiagram
participant C as "客户端"
participant E as "Express 应用"
participant A as "CloudAdapter"
participant H as "ActivityHandler"
C->>E : "POST /api/messages 或自定义路径"
E->>A : "process(req,res)"
A-->>H : "回调 run(context)"
H-->>E : "响应/继续处理"
```

**图表来源**
- [extensions/msteams/src/monitor.ts](file://extensions/msteams/src/monitor.ts#L282-L296)
- [extensions/msteams/src/messenger.ts](file://extensions/msteams/src/messenger.ts#L384-L399)

**章节来源**
- [extensions/msteams/src/monitor.ts](file://extensions/msteams/src/monitor.ts#L39-L63)
- [extensions/msteams/src/monitor.ts](file://extensions/msteams/src/monitor.ts#L282-L296)
- [extensions/msteams/src/inbound.ts](file://extensions/msteams/src/inbound.ts#L9-L49)

### 团队权限管理与频道路由
- 访问控制
  - DM：默认 pairing，支持 allowFrom 白名单；支持名称匹配开关
  - 群组：默认 allowlist，支持 teams.allowlist 限定团队/频道；支持 per-team/per-channel 覆盖
  - 参考路径：[docs/channels/msteams.md](file://docs/channels/msteams.md#L85-L140)
- 目标解析
  - 用户：支持 user:ID 或 display name（需 Graph 权限）
  - 群组/频道：支持 conversation:ID 或 Team/Channel 名称解析
  - 参考路径：[extensions/msteams/src/channel.ts](file://extensions/msteams/src/channel.ts#L159-L179)
- 目录查询
  - 支持允许列表与 live 查询（Graph）
  - 参考路径：[extensions/msteams/src/channel.ts](file://extensions/msteams/src/channel.ts#L180-L239)

```mermaid
flowchart TD
A["输入目标"] --> B{"是否带前缀"}
B --> |user:| C["按 ID 匹配或 Graph 解析"]
B --> |conversation:| D["直接使用群组/频道 ID"]
B --> |无前缀| E["Team/Channel 解析"]
C --> F["输出标准化 ID"]
D --> F
E --> F
```

**图表来源**
- [extensions/msteams/src/channel.ts](file://extensions/msteams/src/channel.ts#L159-L179)

**章节来源**
- [docs/channels/msteams.md](file://docs/channels/msteams.md#L85-L140)
- [extensions/msteams/src/channel.ts](file://extensions/msteams/src/channel.ts#L159-L179)
- [extensions/msteams/src/channel.ts](file://extensions/msteams/src/channel.ts#L180-L239)

### 消息格式转换与回复样式
- 文本分片
  - 基于 Markdown 表格模式与分片模式（长度/换行）进行切分
  - 参考路径：[extensions/msteams/src/messenger.ts](file://extensions/msteams/src/messenger.ts#L202-L262)
- 回复样式
  - thread（嵌套线程）vs top-level（顶部发布），根据频道 UI 风格选择
  - 参考路径：[docs/channels/msteams.md](file://docs/channels/msteams.md#L487-L518)
- 提及解析
  - 从文本解析 @mention 实体并清理 Teams 特有标签
  - 参考路径：[extensions/msteams/src/messenger.ts](file://extensions/msteams/src/messenger.ts#L274-L282)，[extensions/msteams/src/inbound.ts](file://extensions/msteams/src/inbound.ts#L36-L49)

```mermaid
flowchart TD
In["原始文本"] --> TableMode["解析 Markdown 表格模式"]
TableMode --> Chunk["按模式分片"]
Chunk --> Mentions["解析 @mention 实体"]
Mentions --> Out["渲染后的消息数组"]
```

**图表来源**
- [extensions/msteams/src/messenger.ts](file://extensions/msteams/src/messenger.ts#L202-L282)

**章节来源**
- [extensions/msteams/src/messenger.ts](file://extensions/msteams/src/messenger.ts#L202-L282)
- [extensions/msteams/src/inbound.ts](file://extensions/msteams/src/inbound.ts#L36-L49)
- [docs/channels/msteams.md](file://docs/channels/msteams.md#L487-L518)

### 文件上传与分享（群组/频道）
- 上传策略
  - 个人聊天：小图片可内联 base64；大文件或非图片触发 FileConsentCard
  - 群组/频道：优先 SharePoint 上传并生成原生文件卡片；未配置 SharePoint 时回退 OneDrive 并发送链接
  - 参考路径：[extensions/msteams/src/send.ts](file://extensions/msteams/src/send.ts#L94-L304)，[extensions/msteams/src/messenger.ts](file://extensions/msteams/src/messenger.ts#L296-L370)
- Graph 权限
  - 读取/写入文件、按用户分享（可选 Chat.Read.All）
  - 参考路径：[docs/channels/msteams.md](file://docs/channels/msteams.md#L531-L597)，[extensions/msteams/src/graph.ts](file://extensions/msteams/src/graph.ts#L52-L82)

```mermaid
flowchart TD
Start(["发送文件"]) --> Type{"聊天类型"}
Type --> |个人| P1["小图片: 内联 base64"]
Type --> |个人| P2["大文件/非图片: FileConsentCard"]
Type --> |群组/频道| G1["配置 SharePoint?"]
G1 --> |是| SP["上传 SharePoint + 原生文件卡片"]
G1 --> |否| OD["上传 OneDrive + 链接"]
P1 --> End(["完成"])
P2 --> End
SP --> End
OD --> End
```

**图表来源**
- [extensions/msteams/src/send.ts](file://extensions/msteams/src/send.ts#L94-L304)
- [extensions/msteams/src/messenger.ts](file://extensions/msteams/src/messenger.ts#L296-L370)

**章节来源**
- [extensions/msteams/src/send.ts](file://extensions/msteams/src/send.ts#L94-L304)
- [extensions/msteams/src/messenger.ts](file://extensions/msteams/src/messenger.ts#L296-L370)
- [extensions/msteams/src/graph.ts](file://extensions/msteams/src/graph.ts#L52-L82)
- [docs/channels/msteams.md](file://docs/channels/msteams.md#L531-L597)

### 机器人权限与企业合规
- RSC 权限
  - 通道读/写、成员/所有者读、设置读、团队成员/设置读
  - 群组聊天读
  - 参考路径：[docs/channels/msteams.md](file://docs/channels/msteams.md#L293-L311)
- Graph 权限
  - ChannelMessage.Read.All、Chat.Read.All、Sites.ReadWrite.All、User.Read.All（可选）
  - 参考路径：[docs/channels/msteams.md](file://docs/channels/msteams.md#L417-L429)
- 合规与审计
  - 建议启用 Graph 历史读取以补齐离线消息；严格控制媒体来源与鉴权头域名白名单
  - 参考路径：[docs/channels/msteams.md](file://docs/channels/msteams.md#L417-L465)

**章节来源**
- [docs/channels/msteams.md](file://docs/channels/msteams.md#L293-L311)
- [docs/channels/msteams.md](file://docs/channels/msteams.md#L417-L465)

### API 使用示例与错误处理
- 发送文本/媒体
  - 参考路径：[extensions/msteams/src/send.ts](file://extensions/msteams/src/send.ts#L94-L304)
- 发送投票（Adaptive Cards）
  - 参考路径：[extensions/msteams/src/send.ts](file://extensions/msteams/src/send.ts#L418-L465)
- 发送任意卡片
  - 参考路径：[extensions/msteams/src/send.ts](file://extensions/msteams/src/send.ts#L467-L510)
- 错误分类与提示
  - 参考路径：[extensions/msteams/src/messenger.ts](file://extensions/msteams/src/messenger.ts#L418-L443)，[extensions/msteams/src/send.ts](file://extensions/msteams/src/send.ts#L291-L299)

**章节来源**
- [extensions/msteams/src/send.ts](file://extensions/msteams/src/send.ts#L94-L304)
- [extensions/msteams/src/send.ts](file://extensions/msteams/src/send.ts#L418-L465)
- [extensions/msteams/src/send.ts](file://extensions/msteams/src/send.ts#L467-L510)
- [extensions/msteams/src/messenger.ts](file://extensions/msteams/src/messenger.ts#L418-L443)
- [extensions/msteams/src/send.ts](file://extensions/msteams/src/send.ts#L291-L299)

## 依赖关系分析
- 外部依赖
  - @microsoft/agents-hosting：Bot Framework SDK
  - express：Webhook 服务器
  - 参考路径：[extensions/msteams/package.json](file://extensions/msteams/package.json#L6-L9)
- 内部依赖
  - 插件入口依赖通道适配器与运行时
  - 通道适配器依赖 SDK、凭据、发送器、附件工具、Graph 工具
  - 参考路径：[extensions/msteams/index.ts](file://extensions/msteams/index.ts#L1-L18)，[extensions/msteams/src/channel.ts](file://extensions/msteams/src/channel.ts#L1-L34)

```mermaid
graph LR
IDX["index.ts"] --> CH["channel.ts"]
IDX --> RT["runtime.ts"]
CH --> SDK["sdk.ts"]
CH --> TOK["token.ts"]
CH --> MSG["messenger.ts"]
CH --> ATT["attachments.ts"]
CH --> GR["graph.ts"]
MON["monitor.ts"] --> SDK
MON --> TOK
MSG --> ATT
MSG --> GR
```

**图表来源**
- [extensions/msteams/index.ts](file://extensions/msteams/index.ts#L1-L18)
- [extensions/msteams/src/channel.ts](file://extensions/msteams/src/channel.ts#L1-L34)
- [extensions/msteams/src/sdk.ts](file://extensions/msteams/src/sdk.ts#L1-L34)
- [extensions/msteams/src/token.ts](file://extensions/msteams/src/token.ts#L1-L41)
- [extensions/msteams/src/messenger.ts](file://extensions/msteams/src/messenger.ts#L1-L525)
- [extensions/msteams/src/attachments.ts](file://extensions/msteams/src/attachments.ts#L1-L19)
- [extensions/msteams/src/graph.ts](file://extensions/msteams/src/graph.ts#L1-L82)
- [extensions/msteams/src/monitor.ts](file://extensions/msteams/src/monitor.ts#L1-L346)

**章节来源**
- [extensions/msteams/package.json](file://extensions/msteams/package.json#L6-L9)
- [extensions/msteams/index.ts](file://extensions/msteams/index.ts#L1-L18)
- [extensions/msteams/src/channel.ts](file://extensions/msteams/src/channel.ts#L1-L34)

## 性能考虑
- 超时与并发
  - 合理设置连接空闲、请求、头部超时，避免长耗时导致重复投递与丢包
  - 参考路径：[extensions/msteams/src/monitor.ts](file://extensions/msteams/src/monitor.ts#L39-L63)
- 重试策略
  - 基于错误分类（节流/瞬时）指数退避重试，限制最大延迟
  - 参考路径：[extensions/msteams/src/messenger.ts](file://extensions/msteams/src/messenger.ts#L172-L200)
- 媒体大小与分片
  - 默认最大媒体 100MB；文本分片上限 4000 字符；按换行或长度分片
  - 参考路径：[extensions/msteams/src/messenger.ts](file://extensions/msteams/src/messenger.ts#L202-L216)，[extensions/msteams/src/outbound.ts](file://extensions/msteams/src/outbound.ts#L10-L11)
- 文件上传
  - SharePoint 优先，减少 Bot Framework 附件限制带来的失败率
  - 参考路径：[extensions/msteams/src/send.ts](file://extensions/msteams/src/send.ts#L194-L251)

[本节为通用指导，无需列出具体文件来源]

## 故障排除指南
- 常见问题
  - 图像不显示：检查 Graph 权限与管理员同意；重新安装应用并重启 Teams
  - 无响应：确认 @mention 触发或关闭 requireMention；检查 allowlist
  - 版本不更新：卸载后重新安装并完全退出 Teams
  - Webhook 401：预期行为，使用 Azure Web Chat 测试
  - 参考路径：[docs/channels/msteams.md](file://docs/channels/msteams.md#L745-L760)
- 日志与诊断
  - Webhook 错误记录；会话引用存储用于主动消息
  - 参考路径：[extensions/msteams/src/monitor.ts](file://extensions/msteams/src/monitor.ts#L287-L289)，[extensions/msteams/src/send.ts](file://extensions/msteams/src/send.ts#L514-L530)

**章节来源**
- [docs/channels/msteams.md](file://docs/channels/msteams.md#L745-L760)
- [extensions/msteams/src/monitor.ts](file://extensions/msteams/src/monitor.ts#L287-L289)
- [extensions/msteams/src/send.ts](file://extensions/msteams/src/send.ts#L514-L530)

## 结论
OpenClaw 的 Teams 集成通过插件化架构将 Bot Framework SDK、凭据管理、消息渲染与文件上传解耦，既满足企业级 RSC 权限下的实时消息需求，又通过 Graph API 支持历史读取与更丰富的媒体能力。配合严格的权限控制、会话引用与重试机制，可在复杂企业环境中稳定运行。建议在生产中启用 Graph 历史读取、合理配置媒体白名单与鉴权头域名，并结合监控与审计日志持续优化性能与合规。

[本节为总结性内容，无需列出具体文件来源]

## 附录
- 多租户支持
  - 新建 Bot 建议使用 Single Tenant 类型；多租户 Bot 已弃用
  - 参考路径：[docs/channels/msteams.md](file://docs/channels/msteams.md#L169-L171)
- 审计日志与安全
  - 建议开启 Graph 历史读取以补齐离线消息；严格控制媒体来源与鉴权头域名白名单
  - 参考路径：[docs/channels/msteams.md](file://docs/channels/msteams.md#L417-L465)
- 目标格式参考
  - 用户：user:<ID> 或 user:<显示名>（需 Graph）
  - 群组/频道：conversation:<conversationId>
  - 参考路径：[docs/channels/msteams.md](file://docs/channels/msteams.md#L642-L694)

**章节来源**
- [docs/channels/msteams.md](file://docs/channels/msteams.md#L169-L171)
- [docs/channels/msteams.md](file://docs/channels/msteams.md#L417-L465)
- [docs/channels/msteams.md](file://docs/channels/msteams.md#L642-L694)