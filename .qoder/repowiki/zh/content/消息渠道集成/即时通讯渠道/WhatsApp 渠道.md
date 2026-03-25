# WhatsApp 渠道

<cite>
**本文引用的文件**
- [docs/channels/whatsapp.md](file://docs/channels/whatsapp.md)
- [extensions/whatsapp/src/channel.ts](file://extensions/whatsapp/src/channel.ts)
- [extensions/whatsapp/src/runtime.ts](file://extensions/whatsapp/src/runtime.ts)
- [src/web/session.ts](file://src/web/session.ts)
- [src/web/login-qr.ts](file://src/web/login-qr.ts)
- [src/web/login.ts](file://src/web/login.ts)
- [src/web/inbound/send-api.ts](file://src/web/inbound/send-api.ts)
- [src/web/accounts.ts](file://src/web/accounts.ts)
- [src/web/auto-reply/heartbeat-runner.ts](file://src/web/auto-reply/heartbeat-runner.ts)
- [src/web/auto-reply/monitor/broadcast.ts](file://src/web/auto-reply/monitor/broadcast.ts)
- [src/web/auto-reply/monitor/on-message.ts](file://src/web/auto-reply/monitor/on-message.ts)
- [src/infra/outbound/outbound-session.ts](file://src/infra/outbound/outbound-session.ts)
- [src/whatsapp/normalize.ts](file://src/whatsapp/normalize.ts)
- [src/whatsapp/resolve-outbound-target.ts](file://src/whatsapp/resolve-outbound-target.ts)
- [src/config/zod-schema.providers-whatsapp.ts](file://src/config/zod-schema.providers-whatsapp.ts)
- [ui/src/ui/controllers/channels.ts](file://ui/src/ui/controllers/channels.ts)
- [apps/macos/Sources/OpenClaw/ChannelsStore+Lifecycle.swift](file://apps/macos/Sources/OpenClaw/ChannelsStore+Lifecycle.swift)
- [ui/src/ui/views/channels.whatsapp.ts](file://ui/src/ui/views/channels.whatsapp.ts)
</cite>

## 目录
1. [简介](#简介)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖关系分析](#依赖关系分析)
7. [性能考量](#性能考量)
8. [故障排除指南](#故障排除指南)
9. [结论](#结论)
10. [附录](#附录)

## 简介
本文件系统性阐述 WhatsApp 渠道在 OpenClaw 中的集成实现，覆盖认证机制（QR 登录与会话管理）、消息收发流程、心跳检测与状态管理、以及 WhatsApp 特有功能（多媒体、位置、联系人、群组）。文档同时给出配置要点、API 限制与速率限制建议、错误处理策略，并提供登录流程、会话管理与消息路由的实现细节。

## 项目结构
WhatsApp 渠道由“插件层”和“运行时层”协同工作：插件层定义渠道能力、安全策略、消息编解码与动作；运行时层负责与 Baileys 的 WebSocket 连接、登录、心跳、状态上报等。

```mermaid
graph TB
subgraph "插件层"
WP["whatsapp 插件<br/>channel.ts"]
RT["运行时存取器<br/>runtime.ts"]
end
subgraph "运行时/网关层"
SESS["会话与连接<br/>session.ts"]
LOGIN["登录流程(QR)<br/>login.ts / login-qr.ts"]
HB["心跳执行器<br/>auto-reply/heartbeat-runner.ts"]
SEND["发送 API<br/>inbound/send-api.ts"]
ACC["账号与媒体上限<br/>web/accounts.ts"]
end
subgraph "通用工具"
NORM["目标标准化<br/>whatsapp/normalize.ts"]
TGT["出站目标解析<br/>whatsapp/resolve-outbound-target.ts"]
CFG["配置模式<br/>zod-schema.providers-whatsapp.ts"]
end
WP --> RT
RT --> SESS
RT --> LOGIN
RT --> HB
RT --> SEND
RT --> ACC
WP --> NORM
WP --> TGT
WP --> CFG
```

**图表来源**
- [extensions/whatsapp/src/channel.ts](file://extensions/whatsapp/src/channel.ts#L43-L474)
- [extensions/whatsapp/src/runtime.ts](file://extensions/whatsapp/src/runtime.ts#L1-L7)
- [src/web/session.ts](file://src/web/session.ts#L90-L161)
- [src/web/login.ts](file://src/web/login.ts#L10-L52)
- [src/web/login-qr.ts](file://src/web/login-qr.ts#L1-L206)
- [src/web/auto-reply/heartbeat-runner.ts](file://src/web/auto-reply/heartbeat-runner.ts#L29-L317)
- [src/web/inbound/send-api.ts](file://src/web/inbound/send-api.ts#L56-L100)
- [src/web/accounts.ts](file://src/web/accounts.ts#L152-L166)
- [src/whatsapp/normalize.ts](file://src/whatsapp/normalize.ts#L1-L81)
- [src/whatsapp/resolve-outbound-target.ts](file://src/whatsapp/resolve-outbound-target.ts#L1-L53)
- [src/config/zod-schema.providers-whatsapp.ts](file://src/config/zod-schema.providers-whatsapp.ts#L1-L171)

**章节来源**
- [extensions/whatsapp/src/channel.ts](file://extensions/whatsapp/src/channel.ts#L43-L474)
- [src/web/session.ts](file://src/web/session.ts#L90-L161)

## 核心组件
- 渠道插件：定义 WhatsApp 的能力、安全策略、消息路由、目录、动作与心跳检查。
- 运行时存取器：统一获取 WhatsApp 运行时方法（登录、监听、发送、登出、心跳）。
- 会话与连接：基于 Baileys 的多文件认证状态、WebSocket 生命周期与错误处理。
- 登录流程：QR 生成、等待扫描、保存凭据、重启后重连。
- 心跳与状态：按可见性策略发送“心跳 OK/告警”，记录状态并上报。
- 发送 API：文本、媒体、投票、反应等。
- 账号与媒体：账号级启用、认证目录、媒体大小限制。
- 目标标准化与出站解析：支持 E.164、群 JID、前缀去除与白名单校验。
- 配置模式：Zod 定义的 WhatsApp 配置结构与约束。

**章节来源**
- [extensions/whatsapp/src/channel.ts](file://extensions/whatsapp/src/channel.ts#L43-L474)
- [extensions/whatsapp/src/runtime.ts](file://extensions/whatsapp/src/runtime.ts#L1-L7)
- [src/web/session.ts](file://src/web/session.ts#L90-L161)
- [src/web/login.ts](file://src/web/login.ts#L10-L52)
- [src/web/login-qr.ts](file://src/web/login-qr.ts#L1-L206)
- [src/web/auto-reply/heartbeat-runner.ts](file://src/web/auto-reply/heartbeat-runner.ts#L29-L317)
- [src/web/inbound/send-api.ts](file://src/web/inbound/send-api.ts#L56-L100)
- [src/web/accounts.ts](file://src/web/accounts.ts#L152-L166)
- [src/whatsapp/normalize.ts](file://src/whatsapp/normalize.ts#L1-L81)
- [src/whatsapp/resolve-outbound-target.ts](file://src/whatsapp/resolve-outbound-target.ts#L1-L53)
- [src/config/zod-schema.providers-whatsapp.ts](file://src/config/zod-schema.providers-whatsapp.ts#L1-L171)

## 架构总览
下图展示从 UI 到网关、再到 Baileys 的端到端交互路径，以及心跳与状态上报的关键节点。

```mermaid
sequenceDiagram
participant UI as "UI 控制器<br/>channels.ts / Swift"
participant GW as "网关 RPC"
participant PL as "WhatsApp 插件<br/>channel.ts"
participant RT as "运行时存取器<br/>runtime.ts"
participant WS as "Baileys Socket<br/>session.ts"
participant HB as "心跳执行器<br/>heartbeat-runner.ts"
UI->>GW : 请求显示/刷新 WhatsApp 状态
GW->>PL : 查询渠道状态/登录/登出
PL->>RT : 获取运行时方法
RT->>WS : 创建/复用 Socket 并监听
WS-->>PL : 连接事件/二维码/错误
PL-->>GW : 返回状态摘要
GW-->>UI : 渲染状态与 QR
HB->>PL : 解析心跳可见性与收件人
PL->>RT : 调用发送接口
RT->>WS : sendMessage(...)
WS-->>RT : 返回 messageId
RT-->>PL : 回传结果
PL-->>GW : 记录心跳事件
```

**图表来源**
- [ui/src/ui/controllers/channels.ts](file://ui/src/ui/controllers/channels.ts#L54-L94)
- [apps/macos/Sources/OpenClaw/ChannelsStore+Lifecycle.swift](file://apps/macos/Sources/OpenClaw/ChannelsStore+Lifecycle.swift#L76-L119)
- [extensions/whatsapp/src/channel.ts](file://extensions/whatsapp/src/channel.ts#L43-L474)
- [extensions/whatsapp/src/runtime.ts](file://extensions/whatsapp/src/runtime.ts#L1-L7)
- [src/web/session.ts](file://src/web/session.ts#L90-L161)
- [src/web/auto-reply/heartbeat-runner.ts](file://src/web/auto-reply/heartbeat-runner.ts#L29-L317)

## 详细组件分析

### 认证与登录流程（QR）
- 交互式登录：创建 Baileys Socket，注册 onQr 回调，等待二维码；打印 QR 或通过 UI 展示。
- 保存凭据：使用多文件认证状态存储，自动持久化；首次配对成功后提示保存凭据。
- 重启与重连：若服务端要求重启（特定状态码），关闭旧连接并重新建立；连接断开时记录登出状态。
- UI 集成：前端轮询等待扫码结果，或触发“等待扫描”按钮；登出时清理会话与 QR。

```mermaid
sequenceDiagram
participant CLI as "CLI/Web"
participant LG as "login.ts"
participant QR as "login-qr.ts"
participant Sess as "session.ts"
participant RT as "runtime.ts"
participant UI as "UI 控制器"
CLI->>LG : 启动登录
LG->>Sess : createWaSocket(printQR=true)
Sess-->>LG : 返回 sock 并触发 onQr
LG->>QR : 等待扫码
QR-->>LG : 提供 QR 字符串
LG->>Sess : waitForWaConnection(sock)
Sess-->>LG : 连接成功
LG-->>CLI : 保存凭据并完成登录
UI->>RT : 轮询等待登录结果
RT-->>UI : 返回 connected/message
```

**图表来源**
- [src/web/login.ts](file://src/web/login.ts#L10-L52)
- [src/web/login-qr.ts](file://src/web/login-qr.ts#L1-L206)
- [src/web/session.ts](file://src/web/session.ts#L90-L161)
- [ui/src/ui/controllers/channels.ts](file://ui/src/ui/controllers/channels.ts#L54-L94)
- [apps/macos/Sources/OpenClaw/ChannelsStore+Lifecycle.swift](file://apps/macos/Sources/OpenClaw/ChannelsStore+Lifecycle.swift#L76-L119)

**章节来源**
- [src/web/login.ts](file://src/web/login.ts#L10-L52)
- [src/web/login-qr.ts](file://src/web/login-qr.ts#L1-L206)
- [src/web/session.ts](file://src/web/session.ts#L90-L161)
- [ui/src/ui/controllers/channels.ts](file://ui/src/ui/controllers/channels.ts#L54-L94)
- [apps/macos/Sources/OpenClaw/ChannelsStore+Lifecycle.swift](file://apps/macos/Sources/OpenClaw/ChannelsStore+Lifecycle.swift#L76-L119)

### 会话管理与状态
- 会话生命周期：创建 Socket、监听连接更新、处理 WebSocket 错误、保存凭据。
- 状态摘要：包含是否已链接、运行中、连接状态、最后连接/断开时间、错误信息、自身份 Id 等。
- 自检与问题收集：检查是否启用、是否已链接、是否有活动监听器；收集运行时问题（如断线、错误）。

```mermaid
flowchart TD
Start(["开始"]) --> CreateSock["创建 Baileys Socket"]
CreateSock --> Listen["监听 connection.update / creds.update / ws.error"]
Listen --> SaveCreds["保存凭据"]
Listen --> QR{"收到二维码?"}
QR --> |是| ShowQR["展示 QR"]
QR --> |否| Conn{"连接状态?"}
Conn --> |open| Running["运行中"]
Conn --> |close| Disconn["断开/登出"]
Running --> Status["构建状态摘要"]
Disconn --> Status
Status --> End(["结束"])
```

**图表来源**
- [src/web/session.ts](file://src/web/session.ts#L90-L161)
- [extensions/whatsapp/src/channel.ts](file://extensions/whatsapp/src/channel.ts#L365-L435)

**章节来源**
- [src/web/session.ts](file://src/web/session.ts#L90-L161)
- [extensions/whatsapp/src/channel.ts](file://extensions/whatsapp/src/channel.ts#L365-L435)

### 消息发送/接收与路由
- 出站路由：根据目标标准化为 E.164 或群 JID，结合 allowFrom 白名单进行校验；群组与私聊采用不同会话键。
- 入站处理：解析会话键（主会话与群组上下文）、去回显（echo）、构建路由策略；群组上下文注入历史消息。
- 发送 API：支持文本、媒体（含 GIF 播放）、投票、反应；记录出站统计。

```mermaid
sequenceDiagram
participant GW as "网关"
participant PL as "插件 channel.ts"
participant RT as "runtime.ts"
participant WS as "session.ts"
participant MON as "on-message.ts / broadcast.ts"
GW->>PL : 解析出站目标
PL->>RT : sendMessageWhatsApp(...)
RT->>WS : sendMessage(...)
WS-->>RT : 返回 messageId
RT-->>PL : 结果
PL-->>GW : 成功/失败
WS-->>MON : 推送入站消息
MON->>MON : 构建会话键/去回显/注入上下文
MON-->>GW : 触发回复/路由
```

**图表来源**
- [src/infra/outbound/outbound-session.ts](file://src/infra/outbound/outbound-session.ts#L353-L408)
- [src/web/inbound/send-api.ts](file://src/web/inbound/send-api.ts#L56-L100)
- [src/web/auto-reply/monitor/on-message.ts](file://src/web/auto-reply/monitor/on-message.ts#L63-L96)
- [src/web/auto-reply/monitor/broadcast.ts](file://src/web/auto-reply/monitor/broadcast.ts#L14-L45)

**章节来源**
- [src/infra/outbound/outbound-session.ts](file://src/infra/outbound/outbound-session.ts#L353-L408)
- [src/web/inbound/send-api.ts](file://src/web/inbound/send-api.ts#L56-L100)
- [src/web/auto-reply/monitor/on-message.ts](file://src/web/auto-reply/monitor/on-message.ts#L63-L96)
- [src/web/auto-reply/monitor/broadcast.ts](file://src/web/auto-reply/monitor/broadcast.ts#L14-L45)

### 心跳检测与状态管理
- 可见性策略：按通道配置决定是否显示“心跳 OK”、是否显示告警、是否使用指示器。
- 收件人解析：支持指定 to 或全量广播；空回复时可选择发送“OK”或静默。
- 媒体告警：告警内容含媒体时自动降级为纯文本。
- 事件上报：记录发送状态、预览、是否含媒体、指示器类型等。

```mermaid
flowchart TD
Enter(["心跳执行"]) --> Resolve["解析可见性/收件人"]
Resolve --> Empty{"回复为空?"}
Empty --> |是| OkOnly["可选发送 OK"]
OkOnly --> Emit1["上报事件(OK/空)"]
Empty --> |否| Media{"含媒体?"}
Media --> |是| Warn["警告并降级为文本"]
Media --> |否| Send["发送文本"]
Warn --> Send
Send --> Emit2["上报事件(已发送)"]
Emit1 --> Exit(["结束"])
Emit2 --> Exit
```

**图表来源**
- [src/web/auto-reply/heartbeat-runner.ts](file://src/web/auto-reply/heartbeat-runner.ts#L29-L317)

**章节来源**
- [src/web/auto-reply/heartbeat-runner.ts](file://src/web/auto-reply/heartbeat-runner.ts#L29-L317)

### WhatsApp 特有功能
- 多媒体：支持图片、视频、音频（语音消息）、文档；GIF 可开启播放；首项媒体可带标题；HTTP/本地路径均可。
- 位置与联系人：位置与联系人 payload 在入站前被规范化为文本上下文后再路由。
- 群组管理：群组会话隔离；支持 requireMention、工具策略、介绍提示；目录列出群组与成员。
- 反应与投票：支持 reaction 动作与 poll 投票；动作受策略门控。

**章节来源**
- [src/web/inbound/send-api.ts](file://src/web/inbound/send-api.ts#L56-L100)
- [extensions/whatsapp/src/channel.ts](file://extensions/whatsapp/src/channel.ts#L208-L212)
- [docs/channels/whatsapp.md](file://docs/channels/whatsapp.md#L228-L239)

### 配置与策略
- 访问控制：DM 策略（pairing/allowlist/open/disabled）、允许来源（E.164）、群策略与群发送者白名单。
- 会话与历史：DM 会话作用域、群组历史注入上限、DM 历史上限。
- 交付与媒体：文本分片长度与模式、媒体大小上限（账号级覆盖）、发送已读回执、ACK 反应。
- 工具与动作：动作门控（reactions/polls）、通道写入开关。

```mermaid
classDiagram
class WhatsAppConfig {
+enabled : boolean
+dmPolicy : enum
+allowFrom : string[]
+groupPolicy : enum
+groupAllowFrom : string[]
+groups : map
+textChunkLimit : number
+mediaMaxMb : number
+sendReadReceipts : boolean
+ackReaction : object
+configWrites : boolean
}
class AccountConfig {
+name : string
+enabled : boolean
+authDir : string
+mediaMaxMb : number
}
WhatsAppConfig --> AccountConfig : "accounts"
```

**图表来源**
- [src/config/zod-schema.providers-whatsapp.ts](file://src/config/zod-schema.providers-whatsapp.ts#L14-L171)

**章节来源**
- [src/config/zod-schema.providers-whatsapp.ts](file://src/config/zod-schema.providers-whatsapp.ts#L14-L171)
- [docs/channels/whatsapp.md](file://docs/channels/whatsapp.md#L292-L316)

### 目标标准化与出站解析
- 支持前缀 whatsapp:、用户 JID（含 lid）、群 JID（@g.us）；E.164 标准化；非法格式拒绝。
- 出站目标解析：若为群 JID 直接允许；私聊需在 allowFrom 白名单或通配符存在。

```mermaid
flowchart TD
In(["输入 to"]) --> Trim["去空白/去前缀"]
Trim --> IsGroup{"是否群 JID?"}
IsGroup --> |是| NormGroup["标准化为 @g.us"]
IsGroup --> |否| NormalizeUser["提取手机号并标准化 E.164"]
NormalizeUser --> Allow{"allowFrom 包含?"}
Allow --> |是| Ok["允许"]
Allow --> |否| Err["错误: 缺少目标"]
NormGroup --> Ok
```

**图表来源**
- [src/whatsapp/normalize.ts](file://src/whatsapp/normalize.ts#L55-L80)
- [src/whatsapp/resolve-outbound-target.ts](file://src/whatsapp/resolve-outbound-target.ts#L8-L52)

**章节来源**
- [src/whatsapp/normalize.ts](file://src/whatsapp/normalize.ts#L1-L81)
- [src/whatsapp/resolve-outbound-target.ts](file://src/whatsapp/resolve-outbound-target.ts#L1-L53)

## 依赖关系分析
- 插件依赖运行时存取器以访问底层方法（登录、监听、发送、心跳、登出）。
- 运行时依赖会话模块创建/维护 Baileys Socket，并处理连接与错误。
- 发送 API 依赖 Socket 发送消息并记录出站统计。
- 心跳执行器依赖配置解析可见性与收件人列表。
- UI 通过 RPC 与网关交互，轮询登录状态与 QR。

```mermaid
graph LR
UI["UI 控制器"] --> GW["网关 RPC"]
GW --> CH["channel.ts"]
CH --> RT["runtime.ts"]
RT --> SESS["session.ts"]
RT --> SEND["inbound/send-api.ts"]
RT --> HB["heartbeat-runner.ts"]
CH --> NORM["normalize.ts"]
CH --> TGT["resolve-outbound-target.ts"]
CH --> CFG["zod-schema.providers-whatsapp.ts"]
```

**图表来源**
- [extensions/whatsapp/src/channel.ts](file://extensions/whatsapp/src/channel.ts#L43-L474)
- [extensions/whatsapp/src/runtime.ts](file://extensions/whatsapp/src/runtime.ts#L1-L7)
- [src/web/session.ts](file://src/web/session.ts#L90-L161)
- [src/web/inbound/send-api.ts](file://src/web/inbound/send-api.ts#L56-L100)
- [src/web/auto-reply/heartbeat-runner.ts](file://src/web/auto-reply/heartbeat-runner.ts#L29-L317)
- [src/whatsapp/normalize.ts](file://src/whatsapp/normalize.ts#L1-L81)
- [src/whatsapp/resolve-outbound-target.ts](file://src/whatsapp/resolve-outbound-target.ts#L1-L53)
- [src/config/zod-schema.providers-whatsapp.ts](file://src/config/zod-schema.providers-whatsapp.ts#L1-L171)

**章节来源**
- [extensions/whatsapp/src/channel.ts](file://extensions/whatsapp/src/channel.ts#L43-L474)
- [extensions/whatsapp/src/runtime.ts](file://extensions/whatsapp/src/runtime.ts#L1-L7)
- [src/web/session.ts](file://src/web/session.ts#L90-L161)
- [src/web/inbound/send-api.ts](file://src/web/inbound/send-api.ts#L56-L100)
- [src/web/auto-reply/heartbeat-runner.ts](file://src/web/auto-reply/heartbeat-runner.ts#L29-L317)
- [src/whatsapp/normalize.ts](file://src/whatsapp/normalize.ts#L1-L81)
- [src/whatsapp/resolve-outbound-target.ts](file://src/whatsapp/resolve-outbound-target.ts#L1-L53)
- [src/config/zod-schema.providers-whatsapp.ts](file://src/config/zod-schema.providers-whatsapp.ts#L1-L171)

## 性能考量
- 文本分片：默认 4000 字符，支持按换行优先切分；避免超长文本导致发送失败。
- 媒体优化：默认最大 50MB，自动压缩与尺寸调整；发送失败时首项回退为文本警告。
- 心跳策略：按可见性策略减少噪音；告警含媒体时降级文本，降低传输成本。
- 连接健壮性：WebSocket 错误捕获与日志记录，避免进程崩溃；断线后自动重连与登出检测。

[本节为通用指导，无需具体文件分析]

## 故障排除指南
- 未链接（需要 QR）：执行登录命令并确认状态；若无 QR，检查网络与浏览器指纹。
- 已链接但断线/重连循环：运行诊断命令查看日志；必要时重新登录。
- 发送时无活动监听器：确保网关运行且账户已链接。
- 群消息被忽略：检查群策略、群发送者白名单、群成员白名单、提及规则与 JSON5 重复键问题。
- Bun 运行时警告：建议使用 Node 运行 WhatsApp 网关以获得稳定 Telegram/WhatsApp 运行环境。

**章节来源**
- [docs/channels/whatsapp.md](file://docs/channels/whatsapp.md#L374-L424)

## 结论
WhatsApp 渠道通过插件与运行时的清晰分层，实现了与 Baileys 的稳定集成。其登录流程、会话管理、消息路由、心跳与状态上报均具备完善的可观测性与可运维性。配合严格的访问控制与媒体策略，可在生产环境中安全高效地承载多账号、多群组的消息流转。

## 附录

### 配置示例与参考
- 基础设置：DM 策略、允许来源、群策略与群发送者白名单。
- 交付与媒体：文本分片、媒体上限、发送已读回执、ACK 反应。
- 多账号：默认账号、认证目录、账号级覆盖。
- 运维：通道写入开关、去抖间隔、Web 心跳与重连参数、会话行为（DM 会话作用域、历史注入）。

**章节来源**
- [docs/channels/whatsapp.md](file://docs/channels/whatsapp.md#L24-L124)
- [docs/channels/whatsapp.md](file://docs/channels/whatsapp.md#L292-L316)
- [docs/channels/whatsapp.md](file://docs/channels/whatsapp.md#L343-L364)
- [docs/channels/whatsapp.md](file://docs/channels/whatsapp.md#L426-L446)

### UI 与移动端操作
- 显示 QR、重新链接、等待扫描、登出、刷新状态。
- macOS 侧同样提供等待登录与登出逻辑，轮询返回连接状态与消息。

**章节来源**
- [ui/src/ui/views/channels.whatsapp.ts](file://ui/src/ui/views/channels.whatsapp.ts#L65-L118)
- [ui/src/ui/controllers/channels.ts](file://ui/src/ui/controllers/channels.ts#L54-L94)
- [apps/macos/Sources/OpenClaw/ChannelsStore+Lifecycle.swift](file://apps/macos/Sources/OpenClaw/ChannelsStore+Lifecycle.swift#L76-L119)