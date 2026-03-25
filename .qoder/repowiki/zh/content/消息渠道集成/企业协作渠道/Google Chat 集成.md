# Google Chat 集成

<cite>
**本文档引用的文件**
- [extensions/googlechat/src/channel.ts](file://extensions/googlechat/src/channel.ts)
- [extensions/googlechat/src/auth.ts](file://extensions/googlechat/src/auth.ts)
- [extensions/googlechat/src/api.ts](file://extensions/googlechat/src/api.ts)
- [extensions/googlechat/src/monitor.ts](file://extensions/googlechat/src/monitor.ts)
- [extensions/googlechat/src/monitor-access.ts](file://extensions/googlechat/src/monitor-access.ts)
- [extensions/googlechat/src/accounts.ts](file://extensions/googlechat/src/accounts.ts)
- [extensions/googlechat/src/targets.ts](file://extensions/googlechat/src/targets.ts)
- [extensions/googlechat/src/actions.ts](file://extensions/googlechat/src/actions.ts)
- [extensions/googlechat/src/onboarding.ts](file://extensions/googlechat/src/onboarding.ts)
- [docs/channels/googlechat.md](file://docs/channels/googlechat.md)
- [src/config/zod-schema.providers-core.ts](file://src/config/zod-schema.providers-core.ts)
- [src/hooks/gmail.ts](file://src/hooks/gmail.ts)
- [src/hooks/gmail-ops.ts](file://src/hooks/gmail-ops.ts)
- [docs/automation/gmail-pubsub.md](file://docs/automation/gmail-pubsub.md)
- [src/security/audit.ts](file://src/security/audit.ts)
- [src/security/audit-channel.ts](file://src/security/audit-channel.ts)
- [src/secrets/audit.ts](file://src/secrets/audit.ts)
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
本文件系统性阐述 OpenClaw 与 Google Chat 的集成实现，覆盖认证、消息路由、群组与直接消息处理、Gmail Pub/Sub 集成、实时通知、模板化消息、多组织支持、审计与隐私保护等关键能力。读者无需深入源码即可理解如何部署、配置与运维 Google Chat 通道。

## 项目结构
Google Chat 集成由“插件层”和“核心通道框架”共同构成：
- 插件层：位于 extensions/googlechat，封装 Google Chat 特有逻辑（认证、Webhook、消息处理、动作等）
- 核心通道框架：位于 openclaw/plugin-sdk/googlechat，提供统一的通道抽象、配置模式、安全策略与运行时工具
- 文档与配置：docs/channels/googlechat.md 提供快速上手与配置要点；zod-schema.providers-core.ts 定义配置校验规则

```mermaid
graph TB
subgraph "OpenClaw 核心"
SDK["通道 SDK<br/>googlechat"]
Runtime["运行时环境<br/>core.channel.*"]
Hooks["钩子与自动化<br/>hooks/*"]
end
subgraph "Google Chat 插件"
Plugin["插件入口<br/>channel.ts"]
Auth["认证与令牌<br/>auth.ts"]
API["Chat API 客户端<br/>api.ts"]
Monitor["Webhook 监听器<br/>monitor.ts"]
Access["入站访问控制<br/>monitor-access.ts"]
Accounts["账户解析<br/>accounts.ts"]
Targets["目标解析<br/>targets.ts"]
Actions["消息动作<br/>actions.ts"]
Onboarding["引导配置<br/>onboarding.ts"]
end
SDK --> Plugin
Runtime --> Plugin
Plugin --> Auth
Plugin --> API
Plugin --> Monitor
Monitor --> Access
Plugin --> Accounts
Plugin --> Targets
Plugin --> Actions
Plugin --> Onboarding
Hooks --> Monitor
```

图表来源
- [extensions/googlechat/src/channel.ts](file://extensions/googlechat/src/channel.ts#L1-L550)
- [extensions/googlechat/src/auth.ts](file://extensions/googlechat/src/auth.ts#L1-L138)
- [extensions/googlechat/src/api.ts](file://extensions/googlechat/src/api.ts#L1-L320)
- [extensions/googlechat/src/monitor.ts](file://extensions/googlechat/src/monitor.ts#L1-L549)
- [extensions/googlechat/src/monitor-access.ts](file://extensions/googlechat/src/monitor-access.ts#L1-L358)
- [extensions/googlechat/src/accounts.ts](file://extensions/googlechat/src/accounts.ts#L1-L156)
- [extensions/googlechat/src/targets.ts](file://extensions/googlechat/src/targets.ts#L1-L66)
- [extensions/googlechat/src/actions.ts](file://extensions/googlechat/src/actions.ts#L1-L174)
- [extensions/googlechat/src/onboarding.ts](file://extensions/googlechat/src/onboarding.ts#L1-L261)

章节来源
- [extensions/googlechat/src/channel.ts](file://extensions/googlechat/src/channel.ts#L1-L550)
- [docs/channels/googlechat.md](file://docs/channels/googlechat.md#L1-L262)

## 核心组件
- 插件入口与能力声明：定义通道能力（直聊、群组、线程、媒体、反应）、出站文本分块、线程上下文、目录查询、目标解析与动作适配器
- 认证与令牌：基于 Google Auth Library 的服务账号认证，支持 app-url 与 project-number 两种受众验证
- Chat API 客户端：封装消息发送、更新、删除、附件上传下载、反应 CRUD、DM 查找等
- Webhook 监听器：注册路径、鉴权、入站事件处理、媒体下载、打字指示、回复派发
- 入站访问控制：基于 DM/群组策略、@-提及门禁、配对挑战、命令授权、允许列表
- 账户与目标：服务账号解析、多账户继承、目标规范化、DM 空间解析
- 动作与工具：消息发送、反应管理、反应列表查询
- 引导配置：向导式配置服务账号、受众类型与值、DM 策略与允许列表

章节来源
- [extensions/googlechat/src/channel.ts](file://extensions/googlechat/src/channel.ts#L87-L550)
- [extensions/googlechat/src/auth.ts](file://extensions/googlechat/src/auth.ts#L1-L138)
- [extensions/googlechat/src/api.ts](file://extensions/googlechat/src/api.ts#L1-L320)
- [extensions/googlechat/src/monitor.ts](file://extensions/googlechat/src/monitor.ts#L1-L549)
- [extensions/googlechat/src/monitor-access.ts](file://extensions/googlechat/src/monitor-access.ts#L1-L358)
- [extensions/googlechat/src/accounts.ts](file://extensions/googlechat/src/accounts.ts#L1-L156)
- [extensions/googlechat/src/targets.ts](file://extensions/googlechat/src/targets.ts#L1-L66)
- [extensions/googlechat/src/actions.ts](file://extensions/googlechat/src/actions.ts#L1-L174)
- [extensions/googlechat/src/onboarding.ts](file://extensions/googlechat/src/onboarding.ts#L1-L261)

## 架构总览
下图展示从 Google Chat 到 OpenClaw 的完整请求链路与内部处理流程：

```mermaid
sequenceDiagram
participant GC as "Google Chat"
participant GW as "OpenClaw 网关"
participant MON as "Webhook 监听器"
participant ACC as "账户解析"
participant SEC as "访问控制"
participant RT as "运行时"
participant API as "Chat API 客户端"
GC->>GW : "POST /googlechat (Authorization : Bearer)"
GW->>MON : "路由到 googlechat 路径"
MON->>ACC : "解析账户与受众配置"
ACC-->>MON : "账户与受众参数"
MON->>SEC : "应用 DM/群组策略与提及门禁"
SEC-->>MON : "授权结果"
MON->>RT : "构建入站上下文与会话键"
RT->>RT : "记录会话元数据"
RT->>RT : "开始打字指示"
RT->>RT : "派发回复分块/附件"
RT->>API : "发送消息/上传附件/删除/更新"
API-->>RT : "返回消息名/附件令牌"
RT-->>GW : "完成出站交付"
```

图表来源
- [extensions/googlechat/src/monitor.ts](file://extensions/googlechat/src/monitor.ts#L85-L342)
- [extensions/googlechat/src/monitor-access.ts](file://extensions/googlechat/src/monitor-access.ts#L131-L357)
- [extensions/googlechat/src/api.ts](file://extensions/googlechat/src/api.ts#L135-L189)
- [extensions/googlechat/src/accounts.ts](file://extensions/googlechat/src/accounts.ts#L129-L149)

## 详细组件分析

### 组件一：认证与受众验证（Google OAuth 2.0 与服务账号）
- 支持的服务账号来源：内联 JSON、文件路径、环境变量、SecretRef（需在运行时解析）
- 受众验证支持两种模式：
  - app-url：使用 OAuth2Client 验证 ID Token，校验签发邮箱为 chat@system.gserviceaccount.com 或 Google Workspace Add-ons 服务账号模式
  - project-number：拉取证书并使用 verifySignedJwtWithCertsAsync 校验 JWT
- 令牌缓存：按账户维度缓存 GoogleAuth 实例，避免重复初始化；证书每 10 分钟刷新一次

```mermaid
flowchart TD
Start(["收到 Bearer Token"]) --> CheckBearer{"存在 Token?"}
CheckBearer --> |否| Reject["拒绝：缺失 Token"]
CheckBearer --> |是| CheckAudience{"存在 Audience?"}
CheckAudience --> |否| Reject
CheckAudience --> |是| Type{"受众类型"}
Type --> |app-url| VerifyID["OAuth2Client.verifyIdToken(...)"]
VerifyID --> Issuer{"签发邮箱有效?"}
Issuer --> |是| Allow["允许"]
Issuer --> |否| Reject
Type --> |project-number| FetchCerts["拉取证书"]
FetchCerts --> VerifyJWT["verifySignedJwtWithCertsAsync(...)"]
VerifyJWT --> Allow
```

图表来源
- [extensions/googlechat/src/auth.ts](file://extensions/googlechat/src/auth.ts#L93-L135)

章节来源
- [extensions/googlechat/src/auth.ts](file://extensions/googlechat/src/auth.ts#L1-L138)
- [extensions/googlechat/src/accounts.ts](file://extensions/googlechat/src/accounts.ts#L83-L127)

### 组件二：Webhook 接收与消息处理
- 注册路径：默认 "/googlechat"，可由 webhookPath 或 webhookUrl 决定
- 请求处理：限流、路由到插件、鉴权通过后进入事件处理管线
- 处理流程：
  - 解析事件类型（当前仅处理 MESSAGE）
  - 应用入站访问控制（DM/群组策略、@-提及门禁、配对挑战）
  - 构建入站上下文（会话键、消息体、提及状态、媒体信息）
  - 记录会话元数据
  - 打字指示（消息模式；reaction 模式需用户 OAuth，服务账号不支持）
  - 派发回复（分块文本、附件上传与发送）

```mermaid
flowchart TD
Rcv["接收 Webhook 请求"] --> Auth["受众验证"]
Auth --> |失败| Drop["丢弃请求"]
Auth --> |成功| Parse["解析事件"]
Parse --> Type{"事件类型=MESSAGE?"}
Type --> |否| Drop
Type --> |是| Policy["应用入站访问控制"]
Policy --> |拒绝| Drop
Policy --> |允许| BuildCtx["构建入站上下文"]
BuildCtx --> Typing["发送打字指示消息模式"]
Typing --> Dispatch["派发回复分块/附件"]
Dispatch --> Done["完成"]
```

图表来源
- [extensions/googlechat/src/monitor.ts](file://extensions/googlechat/src/monitor.ts#L85-L342)

章节来源
- [extensions/googlechat/src/monitor.ts](file://extensions/googlechat/src/monitor.ts#L1-L549)
- [extensions/googlechat/src/monitor-access.ts](file://extensions/googlechat/src/monitor-access.ts#L131-L357)

### 组件三：入站访问控制（DM/群组策略与 @-提及门禁）
- DM 策略：支持 pairing、allowlist、open；未知发送者触发配对挑战
- 群组策略：支持 allowlist/open，默认 allowlist；可针对特定空间覆盖
- @-提及门禁：可要求 @-提及才触发命令；支持 botUser 辅助识别机器人身份
- 允许列表：支持用户 ID 与原始邮箱（需启用危险模式），自动警告已废弃的 users/<email> 形式
- 命令授权：根据作者是否在允许列表决定命令是否生效

```mermaid
flowchart TD
Start(["入站消息"]) --> IsGroup{"群组消息?"}
IsGroup --> |是| GroupPolicy["评估群组策略"]
GroupPolicy --> |拒绝| End["丢弃"]
GroupPolicy --> |允许| GroupAllow["检查群组允许列表"]
GroupAllow --> |拒绝| End
GroupAllow --> Mention["@-提及门禁"]
Mention --> |拒绝| End
Mention --> |允许| DM["评估 DM 策略"]
IsGroup --> |否| DM
DM --> Decision{"决策"}
Decision --> |拒绝| Pairing{"是否配对挑战?"}
Pairing --> |是| Challenge["发送配对提示"] --> End
Pairing --> |否| End
Decision --> |允许| Next["继续处理"]
```

图表来源
- [extensions/googlechat/src/monitor-access.ts](file://extensions/googlechat/src/monitor-access.ts#L131-L357)

章节来源
- [extensions/googlechat/src/monitor-access.ts](file://extensions/googlechat/src/monitor-access.ts#L1-L358)

### 组件四：出站消息与动作（发送、反应、附件）
- 出站发送：支持文本分块（默认 4000 字符）、线程回复、附件上传与发送
- 动作接口：支持 send、react、reactions；反应支持移除与列出
- 附件处理：远程媒体下载、缓冲区大小限制、multipart 上传

```mermaid
sequenceDiagram
participant RT as "运行时"
participant API as "Chat API 客户端"
RT->>API : "上传附件"
API-->>RT : "返回上传令牌"
RT->>API : "发送消息含附件令牌"
API-->>RT : "返回消息名"
RT->>API : "可选创建/删除/列出反应"
```

图表来源
- [extensions/googlechat/src/actions.ts](file://extensions/googlechat/src/actions.ts#L70-L173)
- [extensions/googlechat/src/api.ts](file://extensions/googlechat/src/api.ts#L191-L287)

章节来源
- [extensions/googlechat/src/actions.ts](file://extensions/googlechat/src/actions.ts#L1-L174)
- [extensions/googlechat/src/api.ts](file://extensions/googlechat/src/api.ts#L1-L320)

### 组件五：账户与目标解析（多账户、DM 解析）
- 账户解析：支持默认账户与多账户继承，服务账号来源优先级与错误提示
- 目标解析：规范化 users/spaces 前缀，DM 场景通过 Chat API 查找对应空间

```mermaid
flowchart TD
Acc["解析账户配置"] --> Merge["合并默认账户与账户配置"]
Merge --> Creds{"服务账号来源"}
Creds --> |内联/文件/环境| OK["可用"]
Creds --> |SecretRef| Err["需运行时解析"]
OK --> Target["解析目标"]
Target --> DM{"是否 DM?"}
DM --> |是| Find["查找 DM 空间"]
DM --> |否| Space["使用空间 ID"]
```

图表来源
- [extensions/googlechat/src/accounts.ts](file://extensions/googlechat/src/accounts.ts#L129-L149)
- [extensions/googlechat/src/targets.ts](file://extensions/googlechat/src/targets.ts#L42-L65)

章节来源
- [extensions/googlechat/src/accounts.ts](file://extensions/googlechat/src/accounts.ts#L1-L156)
- [extensions/googlechat/src/targets.ts](file://extensions/googlechat/src/targets.ts#L1-L66)

### 组件六：Gmail Pub/Sub 集成与实时通知
- Gmail Watch 与 Pub/Sub：通过 gogcli 启动 watch，将历史变更推送到订阅端点
- 端点暴露：推荐 Tailscale Funnel 暴露 /gmail-pubsub 路径，配合 OpenClaw 钩子进行消息模板化投递
- 配置要点：项目选择、API 启用、主题创建与 IAM 绑定、订阅创建与推送端点

```mermaid
flowchart TD
Setup["启用 Gmail/Pub/Sub API"] --> Topic["创建主题并绑定发布角色"]
Topic --> Sub["创建订阅并指向推送端点"]
Sub --> Watch["启动 Gmail Watch"]
Watch --> Push["Gmail 推送历史变更"]
Push --> Hook["gog gmail watch serve 接收并转发到 OpenClaw 钩子"]
```

图表来源
- [src/hooks/gmail-ops.ts](file://src/hooks/gmail-ops.ts#L97-L198)
- [src/hooks/gmail.ts](file://src/hooks/gmail.ts#L224-L271)
- [docs/automation/gmail-pubsub.md](file://docs/automation/gmail-pubsub.md#L1-L257)

章节来源
- [src/hooks/gmail-ops.ts](file://src/hooks/gmail-ops.ts#L97-L198)
- [src/hooks/gmail.ts](file://src/hooks/gmail.ts#L224-L271)
- [docs/automation/gmail-pubsub.md](file://docs/automation/gmail-pubsub.md#L1-L257)

### 组件七：配置与引导（多组织支持、域策略）
- 配置项：服务账号（内联/文件/SecretRef）、受众类型与值、Webhook 路径、DM 策略与允许列表、群组策略与覆盖、反应与打字指示、媒体大小限制
- 引导配置：向导式配置服务账号与受众，支持多账户场景下的默认账户继承
- 多组织支持：通过 SecretRef 与 per-account 配置实现不同组织的独立账户

章节来源
- [src/config/zod-schema.providers-core.ts](file://src/config/zod-schema.providers-core.ts#L713-L762)
- [extensions/googlechat/src/onboarding.ts](file://extensions/googlechat/src/onboarding.ts#L1-L261)
- [docs/channels/googlechat.md](file://docs/channels/googlechat.md#L165-L205)

## 依赖关系分析
- 插件对 SDK 的依赖：通过 openclaw/plugin-sdk/googlechat 提供的工具函数与运行时接口，实现统一的通道行为
- 认证与 API：依赖 google-auth-library 与 Chat API；Webhook 依赖 Node HTTP 服务器路由
- 配置与校验：Zod Schema 定义字段与敏感标记，确保配置一致性与安全性
- 审计与安全：安全审计模块收集通道配置与密钥存储的合规性发现

```mermaid
graph LR
Plugin["googlechat 插件"] --> SDK["通道 SDK"]
Plugin --> AuthLib["google-auth-library"]
Plugin --> API["Chat API"]
Plugin --> Zod["Zod Schema"]
Plugin --> Audit["安全审计"]
```

图表来源
- [extensions/googlechat/src/channel.ts](file://extensions/googlechat/src/channel.ts#L1-L50)
- [extensions/googlechat/src/auth.ts](file://extensions/googlechat/src/auth.ts#L1-L14)
- [src/config/zod-schema.providers-core.ts](file://src/config/zod-schema.providers-core.ts#L713-L757)
- [src/security/audit-channel.ts](file://src/security/audit-channel.ts#L119-L142)

章节来源
- [extensions/googlechat/src/channel.ts](file://extensions/googlechat/src/channel.ts#L1-L50)
- [src/security/audit-channel.ts](file://src/security/audit-channel.ts#L119-L142)

## 性能考虑
- 令牌与证书缓存：减少重复初始化与网络请求
- 媒体下载限流：按最大字节限制读取，避免内存膨胀
- 文本分块：默认 4000 字符，支持换行模式，降低 API 调用次数
- Webhook 并发：内置飞行中请求限流，避免过载

## 故障排除指南
常见问题与定位步骤：
- 405 Method Not Allowed：确认通道已配置、插件已启用、网关已重启、Webhook 路径正确
- 受众验证失败：核对 audienceType 与 audience 值，确保与 Google Chat 应用配置一致
- 无消息到达：检查 Chat 应用的 Webhook URL 与事件订阅；确认域名暴露方式（Tailscale Funnel/Caddy/Cloudflare Tunnel）
- Mention 门禁导致回复被拒：设置 botUser 与 requireMention 行为；或调整群组策略
- 媒体过大：调整 mediaMaxMb 或优化附件尺寸

章节来源
- [docs/channels/googlechat.md](file://docs/channels/googlechat.md#L209-L256)

## 结论
OpenClaw 对 Google Chat 的集成以“插件 + SDK”的方式实现，具备完善的认证、Webhook、访问控制、消息与动作处理能力。结合 Gmail Pub/Sub 钩子，可实现从邮件到聊天的实时通知与模板化投递。通过 Zod 配置校验、SecretRef 与审计模块，保障多组织场景下的安全与合规。

## 附录

### 配置要点速查
- 服务账号来源：serviceAccount / serviceAccountFile / serviceAccountRef
- 受众配置：audienceType（app-url/project-number）+ audience
- Webhook：webhookPath（默认 /googlechat）
- DM 策略：pairing/allowlist/open；允许列表支持 users/<id> 与原始邮箱（危险模式）
- 群组策略：allowlist/open；支持 per-space 覆盖与 @-提及门禁
- 动作：reactions 开启后支持 react/reactions
- 打字指示：message（默认）/reaction（需用户 OAuth）

章节来源
- [docs/channels/googlechat.md](file://docs/channels/googlechat.md#L165-L205)
- [src/config/zod-schema.providers-core.ts](file://src/config/zod-schema.providers-core.ts#L713-L762)