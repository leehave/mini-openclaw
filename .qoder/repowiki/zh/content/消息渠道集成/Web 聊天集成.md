# Web 聊天集成

<cite>
**本文引用的文件**
- [docs/web/webchat.md](file://docs/web/webchat.md)
- [docs/platforms/mac/webchat.md](file://docs/platforms/mac/webchat.md)
- [src/channel-web.ts](file://src/channel-web.ts)
- [src/web/login.ts](file://src/web/login.ts)
- [src/web/active-listener.ts](file://src/web/active-listener.ts)
- [src/gateway/test-helpers.server.ts](file://src/gateway/test-helpers.server.ts)
- [apps/macos/Sources/OpenClaw/GatewayEndpointStore.swift](file://apps/macos/Sources/OpenClaw/GatewayEndpointStore.swift)
- [ui/src/ui/app-render.ts](file://ui/src/ui/app-render.ts)
</cite>

## 目录
1. [简介](#简介)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [组件详解](#组件详解)
6. [依赖关系分析](#依赖关系分析)
7. [性能与可扩展性](#性能与可扩展性)
8. [安全与合规](#安全与合规)
9. [故障排查](#故障排查)
10. [结论](#结论)
11. [附录：使用与定制指南](#附录使用与定制指南)

## 简介
本文件面向需要在 Web 环境中集成聊天 UI 的开发者，系统阐述基于网关 WebSocket 的 WebChat 实现原理、界面与交互设计、连接管理、实时消息传输与状态同步机制，并覆盖控制面板工具、认证、主题与响应式设计、安全、性能优化与浏览器兼容性等要点。文档同时提供组件使用指南与自定义开发建议，帮助快速落地与扩展。

## 项目结构
WebChat 在本仓库中的定位是“网关 WebSocket 的聊天 UI”，不包含本地静态服务器或嵌入式浏览器，而是通过原生应用（macOS/iOS）或控制面板的聊天标签页直接连接到网关 WebSocket，复用相同的会话与路由规则，确保回复始终回到 WebChat。

```mermaid
graph TB
subgraph "客户端"
UI["WebChat 原生视图<br/>或 控制面板聊天标签"]
end
subgraph "网关"
WS["WebSocket 服务端"]
CHAT["聊天通道(chat.*)"]
AUTH["认证与授权"]
end
UI --> WS
WS --> CHAT
WS --> AUTH
```

图表来源
- [docs/web/webchat.md](file://docs/web/webchat.md#L24-L32)
- [docs/platforms/mac/webchat.md](file://docs/platforms/mac/webchat.md#L29-L35)

章节来源
- [docs/web/webchat.md](file://docs/web/webchat.md#L1-L62)
- [docs/platforms/mac/webchat.md](file://docs/platforms/mac/webchat.md#L1-L44)

## 核心组件
- 网关 WebSocket 接口
  - chat.history：历史消息获取（受稳定性限制，可能截断长文本、省略重元数据）
  - chat.send：发送消息
  - chat.inject：向对话注入助手备注（无代理执行）
  - chat.abort：中止运行（保留部分输出可见）
  - 事件：chat、agent、presence、tick、health
- 会话与路由
  - WebChat 使用与其它渠道一致的会话与路由规则；回复总是回到 WebChat
  - 默认主会话（main 或 global），支持切换
- 认证与远程模式
  - 本地模式直连本地网关 WebSocket
  - 远程模式通过 SSH/Tailscale 隧道转发网关 WebSocket 控制端口
- 媒体与自动回复
  - 自动回复心跳、媒体加载与优化、Web 入站/出站消息处理

章节来源
- [docs/web/webchat.md](file://docs/web/webchat.md#L24-L46)
- [src/channel-web.ts](file://src/channel-web.ts#L1-L34)

## 架构总览
WebChat 的整体交互流程如下：客户端通过 WebSocket 连接到网关，使用 chat.* 方法进行历史拉取、消息发送与注入，同时订阅聊天事件以实现状态同步与实时更新。

```mermaid
sequenceDiagram
participant Client as "客户端(WebChat)"
participant WS as "网关 WebSocket"
participant Chat as "聊天通道"
participant Auth as "认证模块"
Client->>WS : 建立连接(携带 Origin/Token)
WS->>Auth : 校验认证(令牌/密码/反向代理)
Auth-->>WS : 认证结果
WS-->>Client : hello-ok
Client->>WS : chat.history(会话ID)
WS->>Chat : 查询历史
Chat-->>WS : 历史消息(可能截断/省略)
WS-->>Client : 历史消息
Client->>WS : chat.send(消息, 媒体, 投票)
WS->>Chat : 发送消息
Chat-->>WS : 确认
WS-->>Client : ack
WS-->>Client : 事件(chat/agent/presence/tick/health)
Client->>Client : 更新界面/状态
```

图表来源
- [docs/web/webchat.md](file://docs/web/webchat.md#L24-L32)
- [src/gateway/test-helpers.server.ts](file://src/gateway/test-helpers.server.ts#L668-L704)

章节来源
- [docs/web/webchat.md](file://docs/web/webchat.md#L24-L46)
- [src/gateway/test-helpers.server.ts](file://src/gateway/test-helpers.server.ts#L668-L704)

## 组件详解

### WebSocket 连接与认证
- 客户端连接时需设置 Origin 头，用于跨域与来源校验
- 支持多种认证模式：令牌、密码、可信代理反向代理认证
- 连接成功后收到 hello-ok，随后进入消息收发与事件订阅阶段

章节来源
- [src/gateway/test-helpers.server.ts](file://src/gateway/test-helpers.server.ts#L668-L704)
- [docs/web/webchat.md](file://docs/web/webchat.md#L55-L61)

### 历史消息与状态同步
- chat.history 从网关获取，受稳定性约束：长文本字段可能被截断、重元数据可能省略、超大条目替换为占位提示
- chat.inject 可直接注入助手备注并广播至 UI（不触发代理执行）
- 中止运行时，若存在缓冲输出，网关会持久化到历史并标记中止元数据；网关不可达时 UI 为只读

章节来源
- [docs/web/webchat.md](file://docs/web/webchat.md#L24-L32)

### 消息发送与媒体处理
- 支持文本、媒体（图片等）、投票等消息类型
- 媒体优化与加载由专用模块负责，确保传输效率与兼容性
- 出站消息通过 sendMessageWhatsApp 调用，入站消息解析与占位符提取由 inbound 模块处理

章节来源
- [src/channel-web.ts](file://src/channel-web.ts#L13-L22)

### 会话与路由
- WebChat 使用与其它渠道一致的会话与路由规则，回复总是回到 WebChat
- 默认主会话（main 或 global），支持在 UI 中切换
- 首次引导使用专用会话，避免与常规会话混淆

章节来源
- [docs/web/webchat.md](file://docs/web/webchat.md#L14-L16)
- [docs/platforms/mac/webchat.md](file://docs/platforms/mac/webchat.md#L31-L35)

### 登录与会话生命周期
- loginWeb 负责创建与等待 WhatsApp Web 连接，处理常见错误码（如 515 重启、登出）
- 会话登录后保存凭据，后续发送无需重复扫码
- 会话关闭前等待 Baileys 事件刷新，确保最终事件落盘

章节来源
- [src/web/login.ts](file://src/web/login.ts#L10-L79)

### 控制面板与工具面板
- 控制面板的 Agents 工具面板通过 tools.catalog 获取运行时目录，标注 core 与 plugin:<id>，并区分可选工具
- 若 catalog 不可用，回退内置静态列表
- 配置编辑影响展示与覆盖，但实际访问仍遵循策略优先级（allow/deny）

章节来源
- [docs/web/webchat.md](file://docs/web/webchat.md#L34-L41)

### 主题与响应式设计
- UI 渲染层提供导航折叠、品牌区、状态指示等基础布局
- 通过类名组合实现不同状态下的样式切换（如聊天焦点、导航折叠、引导态）

章节来源
- [ui/src/ui/app-render.ts](file://ui/src/ui/app-render.ts#L236-L265)

### 平台集成（macOS）
- macOS 应用将 WebChat 视图为原生 SwiftUI 视图内嵌
- 本地模式直连本地网关；远程模式通过 SSH 隧道转发控制端口
- 日志子系统与分类便于调试

章节来源
- [docs/platforms/mac/webchat.md](file://docs/platforms/mac/webchat.md#L1-L44)

## 依赖关系分析
WebChat 的核心依赖围绕“网关 WebSocket + 会话/路由 + 认证 + 媒体处理”展开，模块间职责清晰、耦合度低，便于测试与扩展。

```mermaid
graph LR
Login["loginWeb<br/>登录与会话管理"] --> Session["createWaSocket/waitForWaConnection<br/>会话建立/等待"]
Session --> Outbound["sendMessageWhatsApp<br/>出站消息"]
Session --> Inbound["monitorWebInbox/extract*<br/>入站消息解析"]
Session --> Media["loadWebMedia/optimizeImageToJpeg<br/>媒体处理"]
Login --> Auth["认证配置(gateway.auth.*)"]
UI["WebChat UI"] --> WS["chat.history/chat.send/chat.inject<br/>事件(chat/agent/presence/tick/health)"]
WS --> Auth
WS --> Session
```

图表来源
- [src/web/login.ts](file://src/web/login.ts#L10-L79)
- [src/channel-web.ts](file://src/channel-web.ts#L1-L34)
- [docs/web/webchat.md](file://docs/web/webchat.md#L24-L46)

章节来源
- [src/web/login.ts](file://src/web/login.ts#L10-L79)
- [src/channel-web.ts](file://src/channel-web.ts#L1-L34)
- [docs/web/webchat.md](file://docs/web/webchat.md#L24-L46)

## 性能与可扩展性
- 历史消息截断与元数据省略：chat.history 返回受限，避免内存与带宽压力
- 媒体优化：图片 JPEG 优化与大小限制，降低传输成本
- 事件驱动：chat/agent/presence/tick/health 事件按需推送，减少轮询开销
- 远程隧道：SSH/Tailscale 隧道仅转发控制端口，降低网络复杂度
- 可扩展点：工具目录 catalog 动态获取，支持插件生态扩展

章节来源
- [docs/web/webchat.md](file://docs/web/webchat.md#L24-L41)
- [src/channel-web.ts](file://src/channel-web.ts#L1-L34)

## 安全与合规
- 认证模式：支持令牌、密码、可信代理反向代理认证，满足不同部署场景
- 远程模式：仅转发 WebSocket 控制端口，最小暴露面
- Origin 校验：客户端连接时携带 Origin，防止跨域滥用
- 会话隔离：默认主会话与首开引导会话分离，降低误操作风险
- 平台侧：macOS 应用日志子系统与分类，便于审计与问题定位

章节来源
- [docs/web/webchat.md](file://docs/web/webchat.md#L55-L61)
- [docs/platforms/mac/webchat.md](file://docs/platforms/mac/webchat.md#L37-L43)
- [src/gateway/test-helpers.server.ts](file://src/gateway/test-helpers.server.ts#L668-L704)

## 故障排查
- 连接失败
  - 检查网关认证配置（令牌/密码/可信代理）
  - 确认 Origin 设置正确
  - 查看 hello-ok 是否返回
- 历史为空或被截断
  - 确认 chat.history 请求参数与会话 ID
  - 接受截断与省略策略，必要时调整消息长度
- 媒体发送异常
  - 确认媒体尺寸与格式符合优化策略
  - 检查 loadWebMedia 与 optimizeImageToJpeg 流程
- 登录问题
  - 错误码 515：会话重启后重试
  - 登出：清理缓存后重新扫码登录
- 远程模式不可达
  - 检查 SSH/Tailscale 隧道是否建立
  - 确认网关端口与绑定地址

章节来源
- [src/web/login.ts](file://src/web/login.ts#L26-L68)
- [src/gateway/test-helpers.server.ts](file://src/gateway/test-helpers.server.ts#L668-L704)
- [docs/web/webchat.md](file://docs/web/webchat.md#L24-L32)

## 结论
WebChat 通过网关 WebSocket 提供统一的聊天体验，具备稳定的会话与路由、灵活的认证与远程模式、完善的事件驱动与媒体处理能力。其模块化设计便于扩展与维护，适合在多平台（macOS/iOS 原生视图、控制面板标签页）中复用同一套 UI 与协议。

## 附录：使用与定制指南

### 快速开始
- 启动网关
- 打开 WebChat UI（macOS/iOS 应用或控制面板聊天标签）
- 确保网关认证已配置（即使本地回环也需认证）

章节来源
- [docs/web/webchat.md](file://docs/web/webchat.md#L18-L23)

### 配置参考（WebChat）
- 无专用 webchat.* 配置块；WebChat 使用网关端点与认证设置
- 关键项：gateway.port、gateway.bind、gateway.auth.*、gateway.remote.*

章节来源
- [docs/web/webchat.md](file://docs/web/webchat.md#L47-L61)

### 自定义开发建议
- UI 层
  - 利用事件驱动更新界面，避免轮询
  - 导航折叠与品牌区可复用现有类名体系
- 协议层
  - 严格遵循 chat.history/chat.send/chat.inject 语义
  - 对 chat.inject 的使用保持谨慎，避免与代理执行混淆
- 认证层
  - 根据部署环境选择合适认证模式
  - Origin 校验与令牌/密码配置需一致
- 媒体层
  - 使用优化后的 JPEG 与大小限制，提升传输效率
- 平台集成
  - macOS 应用可参考 SwiftUI 内嵌视图与日志子系统

章节来源
- [ui/src/ui/app-render.ts](file://ui/src/ui/app-render.ts#L236-L265)
- [docs/platforms/mac/webchat.md](file://docs/platforms/mac/webchat.md#L1-L44)
- [src/channel-web.ts](file://src/channel-web.ts#L1-L34)