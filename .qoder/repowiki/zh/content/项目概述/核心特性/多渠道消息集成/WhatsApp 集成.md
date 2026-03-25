# WhatsApp 集成

<cite>
**本文引用的文件**   
- [src/web/login-qr.ts](file://src/web/login-qr.ts)
- [src/web/session.ts](file://src/web/session.ts)
- [src/web/accounts.ts](file://src/web/accounts.ts)
- [src/web/auth-store.ts](file://src/web/auth-store.ts)
- [src/web/qr-image.ts](file://src/web/qr-image.ts)
- [extensions/whatsapp/src/channel.ts](file://extensions/whatsapp/src/channel.ts)
- [src/channels/plugins/whatsapp-heartbeat.ts](file://src/channels/plugins/whatsapp-heartbeat.ts)
- [docs/channels/whatsapp.md](file://docs/channels/whatsapp.md)
- [skills/wacli/SKILL.md](file://skills/wacli/SKILL.md)
- [apps/macos/Sources/OpenClaw/ChannelsStore+Lifecycle.swift](file://apps/macos/Sources/OpenClaw/ChannelsStore+Lifecycle.swift)
</cite>

## 目录
1. [简介](#简介)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [组件详解](#组件详解)
6. [依赖关系分析](#依赖关系分析)
7. [性能考量](#性能考量)
8. [故障排查指南](#故障排查指南)
9. [结论](#结论)
10. [附录](#附录)

## 简介
本文件面向希望在 OpenClaw 中集成 WhatsApp 的开发者，系统性讲解如何通过 Baileys 实现 WhatsApp Web 渠道接入，覆盖以下主题：
- Baileys 库的使用与会话初始化
- QR 配对流程与二维码渲染
- 会话状态管理与凭据持久化
- 特殊配置要求与安全策略
- 群组消息处理与媒体文件支持
- 完整配置步骤、常见问题与性能优化建议
- 实际代码示例与最佳实践

## 项目结构
WhatsApp 集成由“前端登录与会话管理”“后端通道插件”“配置与策略”“心跳与诊断”等模块协同完成。下图展示与 WhatsApp Web 渠道相关的关键文件与交互：

```mermaid
graph TB
subgraph "Web 登录与会话"
A["src/web/login-qr.ts<br/>启动 QR 登录与等待连接"]
B["src/web/session.ts<br/>创建 Baileys Socket 与事件处理"]
C["src/web/qr-image.ts<br/>生成 PNG Base64 二维码"]
D["src/web/auth-store.ts<br/>凭据读取/备份/清理"]
E["src/web/accounts.ts<br/>账户解析与策略合并"]
end
subgraph "通道插件"
F["extensions/whatsapp/src/channel.ts<br/>通道生命周期与登录/登出"]
end
subgraph "诊断与运维"
G["src/channels/plugins/whatsapp-heartbeat.ts<br/>心跳收件人解析"]
end
A --> B
A --> C
B --> D
F --> A
F --> B
F --> E
G --> E
```

**图表来源**
- [src/web/login-qr.ts](file://src/web/login-qr.ts#L108-L214)
- [src/web/session.ts](file://src/web/session.ts#L90-L161)
- [src/web/qr-image.ts](file://src/web/qr-image.ts#L25-L54)
- [src/web/auth-store.ts](file://src/web/auth-store.ts#L82-L150)
- [src/web/accounts.ts](file://src/web/accounts.ts#L116-L149)
- [extensions/whatsapp/src/channel.ts](file://extensions/whatsapp/src/channel.ts#L455-L471)
- [src/channels/plugins/whatsapp-heartbeat.ts](file://src/channels/plugins/whatsapp-heartbeat.ts#L47-L99)

**章节来源**
- [src/web/login-qr.ts](file://src/web/login-qr.ts#L1-L259)
- [src/web/session.ts](file://src/web/session.ts#L90-L161)
- [src/web/qr-image.ts](file://src/web/qr-image.ts#L1-L55)
- [src/web/auth-store.ts](file://src/web/auth-store.ts#L1-L207)
- [src/web/accounts.ts](file://src/web/accounts.ts#L1-L166)
- [extensions/whatsapp/src/channel.ts](file://extensions/whatsapp/src/channel.ts#L77-L473)
- [src/channels/plugins/whatsapp-heartbeat.ts](file://src/channels/plugins/whatsapp-heartbeat.ts#L1-L100)

## 核心组件
- 登录与会话管理
  - 启动 QR 登录、等待扫码、渲染二维码、超时控制与错误处理
  - Baileys Socket 初始化、事件订阅、连接状态与 WebSocket 错误处理
- 凭据与账户
  - 凭据存在性检查、备份恢复、清理与自读取
  - 多账户配置解析、策略合并与媒体上限计算
- 通道插件
  - 通道生命周期、登录/登出入口、状态上报
- 心跳与诊断
  - 基于会话存储的心跳收件人解析，支持 allowlist 与会话回溯

**章节来源**
- [src/web/login-qr.ts](file://src/web/login-qr.ts#L108-L214)
- [src/web/session.ts](file://src/web/session.ts#L90-L161)
- [src/web/auth-store.ts](file://src/web/auth-store.ts#L51-L102)
- [src/web/accounts.ts](file://src/web/accounts.ts#L116-L166)
- [extensions/whatsapp/src/channel.ts](file://extensions/whatsapp/src/channel.ts#L455-L471)
- [src/channels/plugins/whatsapp-heartbeat.ts](file://src/channels/plugins/whatsapp-heartbeat.ts#L47-L99)

## 架构总览
下图展示从用户触发登录到建立 WhatsApp Web 连接的端到端流程，以及与通道插件、账户解析、凭据存储的关系。

```mermaid
sequenceDiagram
participant U as "用户"
participant CLI as "通道插件(channel.ts)"
participant QR as "登录与二维码(login-qr.ts)"
participant Sess as "会话(session.ts)"
participant Store as "凭据(auth-store.ts)"
U->>CLI : 触发登录(指定账号/强制)
CLI->>QR : startWebLoginWithQr()
QR->>Sess : createWaSocket(onQr回调)
Sess-->>QR : 回调返回 QR 字符串
QR->>QR : 渲染 PNG Base64
QR-->>CLI : 返回二维码数据与提示
U->>QR : 扫码
Sess-->>QR : 连接建立/断开事件
QR-->>CLI : waitForWebLogin() 返回连接结果
CLI->>Store : 登录成功后凭据持久化
```

**图表来源**
- [extensions/whatsapp/src/channel.ts](file://extensions/whatsapp/src/channel.ts#L455-L463)
- [src/web/login-qr.ts](file://src/web/login-qr.ts#L108-L214)
- [src/web/session.ts](file://src/web/session.ts#L90-L161)
- [src/web/auth-store.ts](file://src/web/auth-store.ts#L82-L102)

## 组件详解

### QR 登录与会话等待
- 启动流程
  - 解析配置与账号，判断是否已链接且未强制刷新
  - 若无活动登录或过期，创建新登录任务并注册 onQr 回调
  - 生成二维码 PNG Base64，返回给调用方
- 等待流程
  - 设置超时时间，轮询登录任务的等待 Promise
  - 超时或过期返回提示，否则返回连接成功

```mermaid
flowchart TD
Start(["开始"]) --> Resolve["解析配置与账号"]
Resolve --> Exists{"已链接且未强制?"}
Exists --> |是| ReturnExist["返回已链接提示"]
Exists --> |否| Reset["重置旧登录任务"]
Reset --> CreateSock["创建 Baileys Socket 并注册 onQr"]
CreateSock --> WaitQR["等待 QR 回调"]
WaitQR --> Render["渲染二维码 PNG Base64"]
Render --> WaitConn["等待连接(超时控制)"]
WaitConn --> Done(["结束"])
ReturnExist --> Done
```

**图表来源**
- [src/web/login-qr.ts](file://src/web/login-qr.ts#L108-L214)

**章节来源**
- [src/web/login-qr.ts](file://src/web/login-qr.ts#L108-L214)

### Baileys 会话初始化与事件处理
- 初始化要点
  - 多文件认证状态目录准备与备份恢复
  - 使用最新版本 Baileys，设置浏览器标识、禁用全量历史同步与在线标记
  - 订阅连接更新事件，处理 QR、断开、连接打开等场景
  - WebSocket 层错误捕获，避免未处理异常导致进程崩溃
- 凭据持久化
  - 监听凭证更新事件，异步入队保存，确保断电不丢

```mermaid
sequenceDiagram
participant Sess as "会话(session.ts)"
participant Store as "凭据(auth-store.ts)"
participant Ev as "事件(ev)"
Sess->>Store : maybeRestoreCredsFromBackup()
Sess->>Sess : useMultiFileAuthState()
Sess->>Sess : makeWASocket()
Ev-->>Sess : connection.update(qr/close/open)
Sess-->>Sess : 打印 QR/记录状态/日志
Ev-->>Sess : creds.update
Sess->>Store : enqueueSaveCreds()
```

**图表来源**
- [src/web/session.ts](file://src/web/session.ts#L90-L161)
- [src/web/auth-store.ts](file://src/web/auth-store.ts#L51-L80)

**章节来源**
- [src/web/session.ts](file://src/web/session.ts#L90-L161)
- [src/web/auth-store.ts](file://src/web/auth-store.ts#L51-L80)

### 二维码渲染与显示
- 将 Baileys 返回的 QR 字符串渲染为 PNG 并编码为 Base64，便于前端展示
- 支持缩放与边距参数，保证清晰度与可读性

```mermaid
flowchart TD
In["输入: QR 字符串"] --> Build["构建 QR 码矩阵"]
Build --> Size["计算输出尺寸"]
Size --> Draw["逐像素填充黑点"]
Draw --> Encode["编码为 PNG RGBA"]
Encode --> Out["输出: Base64 PNG"]
```

**图表来源**
- [src/web/qr-image.ts](file://src/web/qr-image.ts#L25-L54)

**章节来源**
- [src/web/qr-image.ts](file://src/web/qr-image.ts#L1-L55)

### 凭据存储与清理
- 存在性检查与备份恢复：若 creds.json 缺失或不可解析，尝试从备份恢复
- 清理策略：兼容旧版 Baileys 目录结构，仅删除相关 JSON 文件，保留 oauth.json
- 自读取：从 creds.json 提取当前绑定的 JID 与 E.164，用于日志与 UI 显示

```mermaid
flowchart TD
Check["检查 creds.json 是否存在且可解析"] --> |是| OK["使用现有凭据"]
Check --> |否| Backup["读取备份 creds.json.bak 并校验"]
Backup --> |有效| Restore["复制备份到 creds.json 并 chmod 600"]
Backup --> |无效| Fail["无法恢复"]
Restore --> OK
OK --> Logout["logoutWeb() 时清理凭据"]
Logout --> Legacy{"是否旧版目录?"}
Legacy --> |是| CleanOld["仅删除 Baileys 相关 JSON"]
Legacy --> |否| RmDir["递归删除凭据目录"]
```

**图表来源**
- [src/web/auth-store.ts](file://src/web/auth-store.ts#L51-L150)

**章节来源**
- [src/web/auth-store.ts](file://src/web/auth-store.ts#L1-L207)

### 账户解析与策略合并
- 账户解析：从配置中解析账号 ID、启用状态、策略、媒体上限等
- 策略合并：优先账号级配置，其次全局通道配置，再回退到默认值
- 媒体上限：提供统一的字节换算函数，支持 per-account 覆盖

```mermaid
classDiagram
class ResolvedWhatsAppAccount {
+string accountId
+boolean enabled
+boolean sendReadReceipts
+string[] allowFrom
+string[] groupAllowFrom
+number mediaMaxMb
+number textChunkLimit
+string chunkMode
}
class AccountsResolver {
+resolveWhatsAppAccount(cfg, accountId) ResolvedWhatsAppAccount
+resolveWhatsAppMediaMaxBytes(account) number
}
AccountsResolver --> ResolvedWhatsAppAccount : "解析并合并策略"
```

**图表来源**
- [src/web/accounts.ts](file://src/web/accounts.ts#L12-L32)
- [src/web/accounts.ts](file://src/web/accounts.ts#L116-L166)

**章节来源**
- [src/web/accounts.ts](file://src/web/accounts.ts#L1-L166)

### 通道插件：登录/登出与状态上报
- 生命周期：描述账号状态、启用/未配置原因、是否已链接
- 登录：封装 startWebLoginWithQr 与 waitForWebLogin
- 登出：调用 logoutWeb 清理凭据并返回结果

```mermaid
sequenceDiagram
participant Ext as "通道插件(channel.ts)"
participant Login as "login-qr.ts"
participant Sess as "session.ts"
Ext->>Login : startWebLoginWithQr()
Login->>Sess : createWaSocket()
Ext->>Login : waitForWebLogin()
Ext->>Sess : logoutWeb()
```

**图表来源**
- [extensions/whatsapp/src/channel.ts](file://extensions/whatsapp/src/channel.ts#L455-L471)
- [src/web/login-qr.ts](file://src/web/login-qr.ts#L108-L214)
- [src/web/session.ts](file://src/web/session.ts#L90-L161)

**章节来源**
- [extensions/whatsapp/src/channel.ts](file://extensions/whatsapp/src/channel.ts#L77-L473)

### 心跳与收件人解析
- 来源优先级：显式 to > 已授权会话单收件人 > 允许列表 > 多个会话收件人
- 去重与排序：基于最近更新时间去重，保持最近联系人优先
- 与配对允许表联动：结合通道允许存储，提升授权命中率

```mermaid
flowchart TD
Opt["输入: to/all"] --> HasTo{"是否指定 to?"}
HasTo --> |是| UseTo["规范化并返回 to"]
HasTo --> |否| Load["读取会话存储与允许表"]
Load --> Filter["过滤非群组/非定时键"]
Filter --> Normalize["规范化 JID 为 E.164"]
Normalize --> Dedup["去重并按更新时间排序"]
Dedup --> Mode{"all 开启?"}
Mode --> |是| All["合并会话与允许表去重返回"]
Mode --> |否| Allow{"允许表存在?"}
Allow --> |是| Auth["返回授权会话或允许表"]
Allow --> |否| OneOrMany["返回单个或多个会话收件人"]
```

**图表来源**
- [src/channels/plugins/whatsapp-heartbeat.ts](file://src/channels/plugins/whatsapp-heartbeat.ts#L47-L99)

**章节来源**
- [src/channels/plugins/whatsapp-heartbeat.ts](file://src/channels/plugins/whatsapp-heartbeat.ts#L1-L100)

### 群组消息处理与媒体支持
- 群组策略
  - 两层控制：群成员允许列表与发送者策略
  - 默认策略与回退规则、提及门禁与激活命令
- 媒体能力
  - 支持图片/视频/音频(PTT)/文档
  - OGG 自动转 Opus；GIF 播放通过视频发送并携带标志
  - 媒体上限与自动优化、失败降级为文本提醒

**章节来源**
- [docs/channels/whatsapp.md](file://docs/channels/whatsapp.md#L157-L316)
- [src/web/accounts.ts](file://src/web/accounts.ts#L152-L160)

### 特殊配置与安全考虑
- 访问控制
  - DM 策略：配对/白名单/开放/禁用；允许列表支持 E.164
  - 群组策略：开放/白名单/禁用；提及门禁与激活命令
- 自聊天保护
  - 当自号出现在允许列表时，跳过自读回执、忽略自触发提及
- ACK 反应
  - 即时反应配置与组内触发策略
- 多账号与凭据
  - 账号选择与默认策略、凭据路径与兼容迁移、登出行为

**章节来源**
- [docs/channels/whatsapp.md](file://docs/channels/whatsapp.md#L134-L364)
- [src/web/accounts.ts](file://src/web/accounts.ts#L116-L149)

### CLI 与工具链补充
- wacli 工具
  - 仅用于向第三方发送消息或检索/同步历史，不参与常规用户聊天
  - 包含认证、同步、诊断、查找与发送等子命令
- 平台集成
  - macOS 端提供等待登录与登出的桥接方法，便于 UI 层调用

**章节来源**
- [skills/wacli/SKILL.md](file://skills/wacli/SKILL.md#L1-L73)
- [apps/macos/Sources/OpenClaw/ChannelsStore+Lifecycle.swift](file://apps/macos/Sources/OpenClaw/ChannelsStore+Lifecycle.swift#L76-L119)

## 依赖关系分析
- 组件耦合
  - 通道插件依赖登录与会话模块，负责对外暴露登录/登出接口
  - 登录模块依赖会话模块创建 Socket，依赖二维码渲染模块生成展示数据
  - 会话模块依赖凭据存储模块进行备份恢复与保存
  - 心跳模块依赖会话存储与配对允许表，用于收件人推导
- 外部依赖
  - Baileys（WhatsApp Web 客户端）、qrcode-terminal（终端 QR）、Pino（日志）

```mermaid
graph LR
Ext["通道插件(channel.ts)"] --> Login["登录(login-qr.ts)"]
Login --> Sess["会话(session.ts)"]
Login --> QRImg["二维码(qr-image.ts)"]
Sess --> Auth["凭据(auth-store.ts)"]
Heartbeat["心跳(whatsapp-heartbeat.ts)"] --> Sessions["会话存储(sessions.js)"]
Heartbeat --> PairStore["配对允许表(pairing-store.js)"]
```

**图表来源**
- [extensions/whatsapp/src/channel.ts](file://extensions/whatsapp/src/channel.ts#L455-L471)
- [src/web/login-qr.ts](file://src/web/login-qr.ts#L108-L214)
- [src/web/session.ts](file://src/web/session.ts#L90-L161)
- [src/web/qr-image.ts](file://src/web/qr-image.ts#L25-L54)
- [src/web/auth-store.ts](file://src/web/auth-store.ts#L82-L102)
- [src/channels/plugins/whatsapp-heartbeat.ts](file://src/channels/plugins/whatsapp-heartbeat.ts#L1-L100)

**章节来源**
- [extensions/whatsapp/src/channel.ts](file://extensions/whatsapp/src/channel.ts#L455-L471)
- [src/web/login-qr.ts](file://src/web/login-qr.ts#L108-L214)
- [src/web/session.ts](file://src/web/session.ts#L90-L161)
- [src/web/qr-image.ts](file://src/web/qr-image.ts#L1-L55)
- [src/web/auth-store.ts](file://src/web/auth-store.ts#L1-L207)
- [src/channels/plugins/whatsapp-heartbeat.ts](file://src/channels/plugins/whatsapp-heartbeat.ts#L1-L100)

## 性能考量
- 连接与重连
  - 关闭全量历史同步与在线标记，降低资源占用
  - WebSocket 错误捕获，避免异常扩散
- 媒体处理
  - 图片自动优化与上限控制，减少传输与存储压力
  - 媒体发送失败时的降级策略，保障用户体验
- 心跳与会话
  - 基于会话存储的收件人解析，避免全量扫描
  - 去重与排序，减少重复通知与抖动

[本节为通用指导，无需列出具体文件来源]

## 故障排查指南
- 未链接（需要 QR）
  - 症状：通道状态显示未链接
  - 处理：执行登录命令并确认状态
- 已链接但断连/重连循环
  - 症状：反复断开重连
  - 处理：运行诊断命令与查看日志，必要时重新登录
- 发送时无活动监听器
  - 症状：发送失败（无监听器）
  - 处理：确保网关运行且账号已链接
- 群消息被忽略
  - 排查顺序：群策略、允许列表、提及门禁、配置重复键覆盖
- Bun 运行时警告
  - 建议：使用 Node 运行 WhatsApp 网关，Bun 不稳定

**章节来源**
- [docs/channels/whatsapp.md](file://docs/channels/whatsapp.md#L374-L424)

## 结论
通过 Baileys 与多文件认证状态，OpenClaw 实现了稳定可靠的 WhatsApp Web 渠道接入。配合完善的登录流程、凭据管理、策略合并与心跳机制，开发者可以快速完成配置并上线生产环境。建议在部署前明确访问控制策略、媒体上限与自聊天保护，并结合诊断与日志持续优化稳定性与性能。

[本节为总结性内容，无需列出具体文件来源]

## 附录

### 配置步骤（概要）
- 配置访问策略与路由边界
- 启动登录（可指定账号与超时）
- 等待扫码并确认连接
- 启动网关并进行首次配对审批（如启用配对模式）

**章节来源**
- [docs/channels/whatsapp.md](file://docs/channels/whatsapp.md#L24-L76)
- [src/web/login-qr.ts](file://src/web/login-qr.ts#L108-L214)

### 常见问题与解决
- 未链接：执行登录命令并检查状态
- 断连：查看 doctor 与日志，必要时重新登录
- 发送失败：确认网关运行与账号链接
- 群消息被忽略：核对策略、允许列表与提及门禁
- 运行时：优先使用 Node，避免 Bun

**章节来源**
- [docs/channels/whatsapp.md](file://docs/channels/whatsapp.md#L374-L424)

### 最佳实践
- 使用独立号码承载自动化消息，降低自聊与误触风险
- 明确 DM 与群组策略，开启配对模式并及时审批
- 合理设置媒体上限与分块策略，关注图片优化与 PTT 兼容
- 定期检查凭据年龄与备份，利用心跳模块维护活跃联系人

**章节来源**
- [docs/channels/whatsapp.md](file://docs/channels/whatsapp.md#L82-L124)
- [src/web/auth-store.ts](file://src/web/auth-store.ts#L173-L180)
- [src/channels/plugins/whatsapp-heartbeat.ts](file://src/channels/plugins/whatsapp-heartbeat.ts#L47-L99)