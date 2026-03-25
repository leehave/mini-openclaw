# API 参考

<cite>
**本文引用的文件**
- [docs/gateway/protocol.md](file://docs/gateway/protocol.md)
- [src/gateway/protocol/schema.ts](file://src/gateway/protocol/schema.ts)
- [src/gateway/server/ws-connection.ts](file://src/gateway/server/ws-connection.ts)
- [src/gateway/client.ts](file://src/gateway/client.ts)
- [src/gateway/http-common.ts](file://src/gateway/http-common.ts)
- [src/gateway/http-auth-helpers.ts](file://src/gateway/http-auth-helpers.ts)
- [src/browser/http-auth.ts](file://src/browser/http-auth.ts)
- [apps/macos/Tests/OpenClawIPCTests/GatewayWebSocketTestSupport.swift](file://apps/macos/Tests/OpenClawIPCTests/GatewayWebSocketTestSupport.swift)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/GatewayChannel.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/GatewayChannel.swift)
- [docs/zh-CN/gateway/openresponses-http-api.md](file://docs/zh-CN/gateway/openresponses-http-api.md)
- [docs/cli/index.md](file://docs/cli/index.md)
- [src/cli/program/register.subclis.ts](file://src/cli/program/register.subclis.ts)
- [src/cli/program/command-registry.ts](file://src/cli/program/command-registry.ts)
- [src/cli/program/routes.ts](file://src/cli/program/routes.ts)
- [scripts/check-no-register-http-handler.mjs](file://scripts/check-no-register-http-handler.mjs)
- [docs/gateway/authentication.md](file://docs/gateway/authentication.md)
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
本参考文档面向开发者与集成者，系统性梳理 OpenClaw 的三类接口规范：WebSocket 控制平面协议、HTTP REST API 与 CLI 命令行接口。内容覆盖连接握手、帧格式、事件与实时交互模式；RESTful 接口的 HTTP 方法、URL 路由、请求响应模式与认证方式；以及 CLI 子命令树、参数与输出风格。文档同时提供错误处理策略、安全与速率限制建议、调试与监控方法，并给出常见用例与客户端实现要点。

## 项目结构
- WebSocket 协议与控制面：位于 docs/gateway/protocol.md 与 src/gateway/protocol/schema.ts，定义握手、帧格式、版本与角色/作用域模型。
- WebSocket 客户端与服务端：src/gateway/server/ws-connection.ts（服务端）、src/gateway/client.ts（通用客户端）、apps/shared/OpenClawKit/Sources/OpenClawKit/GatewayChannel.swift（iOS/macOS 客户端通道）。
- HTTP 公共层与认证：src/gateway/http-common.ts（通用响应、SSE、安全头）、src/gateway/http-auth-helpers.ts（Bearer 认证辅助）、src/browser/http-auth.ts（浏览器请求鉴权）。
- HTTP 插件路由注册：src/plugins/http-registry.ts、scripts/check-no-register-http-handler.mjs（废弃 API 检测）。
- OpenResponses HTTP API：docs/zh-CN/gateway/openresponses-http-api.md（SSE 流式响应、会话行为、请求结构）。
- CLI 参考：docs/cli/index.md、src/cli/program/register.subclis.ts、src/cli/program/command-registry.ts、src/cli/program/routes.ts。
- 认证与密钥轮换：docs/gateway/authentication.md。

```mermaid
graph TB
subgraph "WebSocket 控制面"
WSProto["协议文档<br/>docs/gateway/protocol.md"]
WSSchema["协议 Schema 导出<br/>src/gateway/protocol/schema.ts"]
WSCli["客户端实现<br/>src/gateway/client.ts"]
WSSrv["服务端连接管理<br/>src/gateway/server/ws-connection.ts"]
SwiftCh["Swift 客户端通道<br/>apps/shared/OpenClawKit/GatewayChannel.swift"]
end
subgraph "HTTP 层"
HttpCommon["HTTP 通用响应/安全头/SSE<br/>src/gateway/http-common.ts"]
HttpAuthHelper["HTTP 认证辅助(Bearer)<br/>src/gateway/http-auth-helpers.ts"]
BrowserAuth["浏览器鉴权<br/>src/browser/http-auth.ts"]
OpenResp["OpenResponses HTTP API<br/>docs/zh-CN/gateway/openresponses-http-api.md"]
end
subgraph "CLI"
CliDoc["CLI 参考<br/>docs/cli/index.md"]
CliReg["命令注册/子命令懒加载<br/>src/cli/program/command-registry.ts<br/>src/cli/program/register.subclis.ts"]
CliRoutes["内置路由匹配<br/>src/cli/program/routes.ts"]
end
WSProto --> WSCli
WSProto --> WSSrv
WSSchema --> WSCli
WSSchema --> WSSrv
WSCli --> SwiftCh
HttpCommon --> HttpAuthHelper
HttpAuthHelper --> BrowserAuth
HttpCommon --> OpenResp
CliDoc --> CliReg
CliReg --> CliRoutes
```

图表来源
- [docs/gateway/protocol.md](file://docs/gateway/protocol.md#L1-L261)
- [src/gateway/protocol/schema.ts](file://src/gateway/protocol/schema.ts#L1-L19)
- [src/gateway/server/ws-connection.ts](file://src/gateway/server/ws-connection.ts#L141-L179)
- [src/gateway/client.ts](file://src/gateway/client.ts#L360-L395)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/GatewayChannel.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/GatewayChannel.swift#L511-L541)
- [src/gateway/http-common.ts](file://src/gateway/http-common.ts#L1-L109)
- [src/gateway/http-auth-helpers.ts](file://src/gateway/http-auth-helpers.ts#L1-L30)
- [src/browser/http-auth.ts](file://src/browser/http-auth.ts#L1-L48)
- [docs/zh-CN/gateway/openresponses-http-api.md](file://docs/zh-CN/gateway/openresponses-http-api.md#L53-L132)
- [docs/cli/index.md](file://docs/cli/index.md#L1-L800)
- [src/cli/program/command-registry.ts](file://src/cli/program/command-registry.ts#L303-L317)
- [src/cli/program/register.subclis.ts](file://src/cli/program/register.subclis.ts#L312-L359)
- [src/cli/program/routes.ts](file://src/cli/program/routes.ts#L251-L270)

章节来源
- [docs/gateway/protocol.md](file://docs/gateway/protocol.md#L1-L261)
- [src/gateway/protocol/schema.ts](file://src/gateway/protocol/schema.ts#L1-L19)
- [src/gateway/server/ws-connection.ts](file://src/gateway/server/ws-connection.ts#L141-L179)
- [src/gateway/client.ts](file://src/gateway/client.ts#L360-L395)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/GatewayChannel.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/GatewayChannel.swift#L511-L541)
- [src/gateway/http-common.ts](file://src/gateway/http-common.ts#L1-L109)
- [src/gateway/http-auth-helpers.ts](file://src/gateway/http-auth-helpers.ts#L1-L30)
- [src/browser/http-auth.ts](file://src/browser/http-auth.ts#L1-L48)
- [docs/zh-CN/gateway/openresponses-http-api.md](file://docs/zh-CN/gateway/openresponses-http-api.md#L53-L132)
- [docs/cli/index.md](file://docs/cli/index.md#L1-L800)
- [src/cli/program/command-registry.ts](file://src/cli/program/command-registry.ts#L303-L317)
- [src/cli/program/register.subclis.ts](file://src/cli/program/register.subclis.ts#L312-L359)
- [src/cli/program/routes.ts](file://src/cli/program/routes.ts#L251-L270)

## 核心组件
- WebSocket 协议与帧格式
  - 文档定义了握手流程、帧类型（请求/响应/事件）、序列号与心跳 tick、角色与作用域、设备身份与配对、TLS 与证书固定等。
  - 协议版本通过 schema.ts 导出的各模块定义，客户端需在 connect.params 中声明 min/maxProtocol 并与服务器协商。
- WebSocket 客户端与服务端
  - 服务端在连接建立后发送 connect.challenge，客户端必须等待挑战并在后续 connect 请求中携带签名/nonce。
  - 客户端负责处理事件帧中的 seq 缺失检测、tick 心跳更新、响应帧的 pending 等待与最终确认。
  - Swift 客户端通道解析帧并分发事件，处理 seq 缺失与 tick 更新。
- HTTP 层
  - 提供统一的安全头设置、JSON/SSE 响应工具、400/401/405/413/408/429 等错误响应与速率限制 Retry-After 头。
  - Bearer 认证辅助用于插件与外部系统对接，浏览器请求支持 Bearer 与 Basic（密码）两种解析。
- OpenResponses HTTP API
  - 支持基于 item 的输入结构、SSE 流式输出、用户稳定会话键派生、忽略字段说明。
- CLI
  - 提供完整的命令树、全局选项、输出样式与颜色、子命令懒加载与路由匹配机制。

章节来源
- [docs/gateway/protocol.md](file://docs/gateway/protocol.md#L10-L261)
- [src/gateway/protocol/schema.ts](file://src/gateway/protocol/schema.ts#L1-L19)
- [src/gateway/server/ws-connection.ts](file://src/gateway/server/ws-connection.ts#L141-L179)
- [src/gateway/client.ts](file://src/gateway/client.ts#L360-L395)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/GatewayChannel.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/GatewayChannel.swift#L511-L541)
- [src/gateway/http-common.ts](file://src/gateway/http-common.ts#L1-L109)
- [src/gateway/http-auth-helpers.ts](file://src/gateway/http-auth-helpers.ts#L1-L30)
- [src/browser/http-auth.ts](file://src/browser/http-auth.ts#L1-L48)
- [docs/zh-CN/gateway/openresponses-http-api.md](file://docs/zh-CN/gateway/openresponses-http-api.md#L53-L132)
- [docs/cli/index.md](file://docs/cli/index.md#L1-L800)
- [src/cli/program/register.subclis.ts](file://src/cli/program/register.subclis.ts#L312-L359)
- [src/cli/program/command-registry.ts](file://src/cli/program/command-registry.ts#L303-L317)
- [src/cli/program/routes.ts](file://src/cli/program/routes.ts#L251-L270)

## 架构总览
下图展示从客户端到网关的典型交互路径，包括 WebSocket 控制面与 HTTP API 的协作。

```mermaid
sequenceDiagram
participant Client as "客户端"
participant WS as "WebSocket 控制面"
participant HTTP as "HTTP API 层"
participant Plugin as "插件路由"
Client->>WS : "connect.challenge"
WS-->>Client : "connect.challenge(nonce)"
Client->>WS : "connect(params)"
WS-->>Client : "hello-ok(protocol,policy)"
Client->>WS : "req(method,params)"
WS-->>Client : "res(id,ok,payload|error)"
Client->>HTTP : "GET/POST /api/... (Bearer)"
HTTP->>Plugin : "路由匹配与鉴权"
Plugin-->>HTTP : "业务处理结果"
HTTP-->>Client : "JSON/SSE 响应"
```

图表来源
- [docs/gateway/protocol.md](file://docs/gateway/protocol.md#L22-L78)
- [src/gateway/server/ws-connection.ts](file://src/gateway/server/ws-connection.ts#L141-L179)
- [src/gateway/client.ts](file://src/gateway/client.ts#L360-L395)
- [src/gateway/http-common.ts](file://src/gateway/http-common.ts#L24-L109)
- [src/gateway/http-auth-helpers.ts](file://src/gateway/http-auth-helpers.ts#L7-L29)

## 详细组件分析

### WebSocket 协议与帧格式
- 连接与握手
  - 首帧必须是 connect 请求；服务端先发送 connect.challenge，客户端需在 connect.params.device.nonce 中回显 nonce 并签名挑战。
  - hello-ok 返回协议版本与策略（如 tickIntervalMs），可包含设备令牌与作用域。
- 帧类型
  - 请求：type="req"，包含 id、method、params。
  - 响应：type="res"，包含 id、ok、payload 或 error。
  - 事件：type="event"，包含 event、payload，可选 seq 与 stateVersion。
- 角色与作用域
  - operator：控制平面客户端；node：能力宿主（相机/画布/屏幕/位置/语音等）。
  - operator 作用域示例：operator.read、operator.write、operator.admin、operator.approvals、operator.pairing。
- 设备身份与配对
  - 客户端需在 connect 时提供 device.id、签名、时间戳与 nonce；服务端校验并颁发设备令牌。
- 版本与迁移
  - PROTOCOL_VERSION 在 schema.ts 中集中导出；客户端需声明 min/maxProtocol 并与服务端协商。
  - 旧版签名兼容策略与迁移诊断码见协议文档。
- TLS 与证书固定
  - 支持 WS over TLS，客户端可选择固定证书指纹。

```mermaid
flowchart TD
Start(["连接建立"]) --> Challenge["服务端发送 connect.challenge"]
Challenge --> ClientNonce["客户端回显 nonce 并签名挑战"]
ClientNonce --> ConnectReq["客户端发送 connect(params)"]
ConnectReq --> HelloOK{"服务端同意？"}
HelloOK --> |是| Policy["返回 hello-ok 与策略"]
HelloOK --> |否| Close["关闭连接"]
Policy --> Ready["进入控制面与节点传输"]
```

图表来源
- [docs/gateway/protocol.md](file://docs/gateway/protocol.md#L22-L78)
- [src/gateway/server/ws-connection.ts](file://src/gateway/server/ws-connection.ts#L141-L179)

章节来源
- [docs/gateway/protocol.md](file://docs/gateway/protocol.md#L10-L261)
- [src/gateway/protocol/schema.ts](file://src/gateway/protocol/schema.ts#L1-L19)
- [src/gateway/server/ws-connection.ts](file://src/gateway/server/ws-connection.ts#L141-L179)

### WebSocket 客户端实现要点
- 挑战与重连
  - 客户端收到 connect.challenge 后提取 nonce，随后发送 connect 并保存 nonce 以完成握手。
  - 若握手失败，客户端应关闭连接并报告错误。
- 序列号与心跳
  - 客户端维护 lastSeq，若事件帧 seq 缺失超过连续间隔，触发 gap 回调。
  - 收到 "tick" 事件时更新 lastTick，用于空闲检测与看门狗。
- 响应等待与幂等
  - 客户端为每个请求分配 id，等待对应 res 帧；对于 ack.accepted 的中间态保持等待直到最终结果。
- Swift 客户端通道
  - 解析 GatewayFrame，区分 res 与 event；处理 seq gap 与 tick 更新；忽略 connect.challenge 事件。

```mermaid
sequenceDiagram
participant C as "客户端"
participant S as "服务端"
S-->>C : "event(connect.challenge)"
C->>C : "保存 nonce 并签名"
C->>S : "req(connect)"
S-->>C : "res(hello-ok)"
C->>S : "req(method,params)"
S-->>C : "res(id,ok,payload)"
S-->>C : "event(tick)"
S-->>C : "event(...)"
C->>C : "更新 lastSeq/lastTick"
```

图表来源
- [src/gateway/client.ts](file://src/gateway/client.ts#L360-L395)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/GatewayChannel.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/GatewayChannel.swift#L511-L541)

章节来源
- [src/gateway/client.ts](file://src/gateway/client.ts#L360-L395)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/GatewayChannel.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/GatewayChannel.swift#L511-L541)

### HTTP REST API 与认证
- 统一响应与安全头
  - setDefaultSecurityHeaders 设置 X-Content-Type-Options、Referrer-Policy、Permissions-Policy、HSTS（可选）。
  - sendJson/sendText/sendMethodNotAllowed/sendUnauthorized/sendRateLimited/sendInvalidRequest 提供标准错误响应。
  - setSseHeaders/writeDone 支持 SSE 流式输出。
- Bearer 认证辅助
  - authorizeGatewayBearerRequestOrReply 从 Authorization 头解析 Bearer，结合网关鉴权与速率限制器进行授权。
- 浏览器请求鉴权
  - 支持 Bearer 与 Basic（密码）解析，使用安全比较避免时序攻击。
- OpenResponses HTTP API
  - 支持 item 输入（message/function_call_output 等）、SSE 流式输出、基于 user 的稳定会话键派生、忽略字段说明。

```mermaid
flowchart TD
Req["HTTP 请求"] --> ParseAuth["解析 Authorization 头"]
ParseAuth --> Bearer{"Bearer 存在？"}
Bearer --> |是| AuthZ["authorizeGatewayBearerRequestOrReply"]
Bearer --> |否| Basic{"Basic 存在？"}
Basic --> |是| BasicPwd["解析密码"]
Basic --> |否| Reject["401 Unauthorized"]
AuthZ --> Ok{"授权成功？"}
Ok --> |是| Handler["业务处理器"]
Ok --> |否| RateLimit{"是否限流？"}
RateLimit --> |是| RL["429 Rate Limited"]
RateLimit --> |否| UA["401 Unauthorized"]
Handler --> Resp["JSON/SSE 响应"]
```

图表来源
- [src/gateway/http-common.ts](file://src/gateway/http-common.ts#L11-L109)
- [src/gateway/http-auth-helpers.ts](file://src/gateway/http-auth-helpers.ts#L7-L29)
- [src/browser/http-auth.ts](file://src/browser/http-auth.ts#L37-L48)
- [docs/zh-CN/gateway/openresponses-http-api.md](file://docs/zh-CN/gateway/openresponses-http-api.md#L53-L132)

章节来源
- [src/gateway/http-common.ts](file://src/gateway/http-common.ts#L1-L109)
- [src/gateway/http-auth-helpers.ts](file://src/gateway/http-auth-helpers.ts#L1-L30)
- [src/browser/http-auth.ts](file://src/browser/http-auth.ts#L1-L48)
- [docs/zh-CN/gateway/openresponses-http-api.md](file://docs/zh-CN/gateway/openresponses-http-api.md#L53-L132)

### CLI 命令与路由
- 命令树与全局选项
  - CLI 参考文档列出完整命令树、全局标志（--dev、--profile、--no-color、--version 等）与输出样式。
- 子命令懒加载
  - register.subclis.ts 实现按需注册子命令，提升启动性能；支持按名称替换占位符命令。
- 内置路由匹配
  - routes.ts 定义内置路由集合，findRoutedCommand 根据路径匹配具体命令。
- 插件 HTTP 路由
  - http-registry.ts 注册插件 HTTP 路由，支持 exact/prefix 匹配与 auth 声明；废弃 registerHttpHandler 使用 registerHttpRoute。

```mermaid
graph LR
Root["openclaw"] --> Cmds["命令注册/子命令懒加载<br/>register.subclis.ts"]
Cmds --> Routes["内置路由匹配<br/>routes.ts"]
Routes --> Actions["执行动作/输出"]
Cmds --> Plugins["插件 HTTP 路由<br/>http-registry.ts"]
```

图表来源
- [docs/cli/index.md](file://docs/cli/index.md#L1-L800)
- [src/cli/program/register.subclis.ts](file://src/cli/program/register.subclis.ts#L312-L359)
- [src/cli/program/command-registry.ts](file://src/cli/program/command-registry.ts#L303-L317)
- [src/cli/program/routes.ts](file://src/cli/program/routes.ts#L251-L270)
- [src/plugins/http-registry.ts](file://src/plugins/http-registry.ts#L76-L92)

章节来源
- [docs/cli/index.md](file://docs/cli/index.md#L1-L800)
- [src/cli/program/register.subclis.ts](file://src/cli/program/register.subclis.ts#L312-L359)
- [src/cli/program/command-registry.ts](file://src/cli/program/command-registry.ts#L303-L317)
- [src/cli/program/routes.ts](file://src/cli/program/routes.ts#L251-L270)
- [src/plugins/http-registry.ts](file://src/plugins/http-registry.ts#L76-L92)

## 依赖关系分析
- 协议与实现耦合
  - 协议文档与 schema.ts 是客户端/服务端共同契约；客户端在 connect.params 中声明 min/maxProtocol，服务端据此拒绝不兼容版本。
- 客户端与服务端
  - 服务端负责发送 connect.challenge 并在握手成功后下发 hello-ok；客户端负责挑战处理、序列号与心跳维护。
- HTTP 层与插件生态
  - http-common.ts 为所有 HTTP 响应提供一致的安全与错误语义；http-auth-helpers.ts 将 Bearer 认证与网关鉴权解耦；插件通过 http-registry.ts 注册路由并受 auth 约束。
- CLI 与网关
  - CLI 通过内置路由与子命令懒加载组织命令树；与网关的交互通过 WebSocket 控制面与 HTTP API 协同完成。

```mermaid
graph TB
Proto["协议文档/Schema"] --> Client["WebSocket 客户端"]
Proto --> Server["WebSocket 服务端"]
Common["HTTP 通用层"] --> Auth["认证辅助"]
Auth --> Browser["浏览器鉴权"]
Common --> OpenResp["OpenResponses API"]
CLI["CLI 命令树"] --> Routes["内置路由"]
Routes --> Actions["执行动作"]
Plugins["插件 HTTP 路由"] --> Registry["注册表"]
```

图表来源
- [docs/gateway/protocol.md](file://docs/gateway/protocol.md#L191-L209)
- [src/gateway/protocol/schema.ts](file://src/gateway/protocol/schema.ts#L1-L19)
- [src/gateway/client.ts](file://src/gateway/client.ts#L360-L395)
- [src/gateway/server/ws-connection.ts](file://src/gateway/server/ws-connection.ts#L141-L179)
- [src/gateway/http-common.ts](file://src/gateway/http-common.ts#L11-L109)
- [src/gateway/http-auth-helpers.ts](file://src/gateway/http-auth-helpers.ts#L7-L29)
- [src/browser/http-auth.ts](file://src/browser/http-auth.ts#L37-L48)
- [docs/zh-CN/gateway/openresponses-http-api.md](file://docs/zh-CN/gateway/openresponses-http-api.md#L53-L132)
- [docs/cli/index.md](file://docs/cli/index.md#L1-L800)
- [src/cli/program/routes.ts](file://src/cli/program/routes.ts#L251-L270)
- [src/plugins/http-registry.ts](file://src/plugins/http-registry.ts#L76-L92)

章节来源
- [docs/gateway/protocol.md](file://docs/gateway/protocol.md#L191-L209)
- [src/gateway/protocol/schema.ts](file://src/gateway/protocol/schema.ts#L1-L19)
- [src/gateway/client.ts](file://src/gateway/client.ts#L360-L395)
- [src/gateway/server/ws-connection.ts](file://src/gateway/server/ws-connection.ts#L141-L179)
- [src/gateway/http-common.ts](file://src/gateway/http-common.ts#L11-L109)
- [src/gateway/http-auth-helpers.ts](file://src/gateway/http-auth-helpers.ts#L7-L29)
- [src/browser/http-auth.ts](file://src/browser/http-auth.ts#L37-L48)
- [docs/zh-CN/gateway/openresponses-http-api.md](file://docs/zh-CN/gateway/openresponses-http-api.md#L53-L132)
- [docs/cli/index.md](file://docs/cli/index.md#L1-L800)
- [src/cli/program/routes.ts](file://src/cli/program/routes.ts#L251-L270)
- [src/plugins/http-registry.ts](file://src/plugins/http-registry.ts#L76-L92)

## 性能考量
- WebSocket
  - 使用 seq 缺失检测与 lastTick 心跳，有助于及时发现连接异常与丢包。
  - 服务端策略（如 tickIntervalMs）影响保活频率与资源占用。
- HTTP
  - SSE 流式输出适合长时任务；合理设置超时与缓冲大小，避免内存压力。
  - 统一的安全头与错误响应减少前端适配成本。
- CLI
  - 子命令懒加载降低启动时间；内置路由匹配避免冗余解析。

## 故障排查指南
- WebSocket
  - 挑战缺失/无效：检查 connect.challenge 是否到达、nonce 是否正确回显与签名。
  - 序列号断层：关注 gap 回调，必要时重建连接。
  - 心跳缺失：确认 tick 是否持续，否则视为连接空闲或异常。
- HTTP
  - 401/403：确认 Bearer Token 正确且未过期；检查网关鉴权配置与速率限制。
  - 429：根据 Retry-After 头等待后再试；检查限流策略与配额。
  - 413/408：请求体过大或读取超时，调整负载或分片。
- CLI
  - 子命令未加载：确认 register.subclis.ts 的懒加载逻辑与 argv 解析。
  - 插件路由冲突：遵循 exact/prefix 同级 auth 一致的规则，避免覆盖冲突。

章节来源
- [src/gateway/client.ts](file://src/gateway/client.ts#L360-L395)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/GatewayChannel.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/GatewayChannel.swift#L511-L541)
- [src/gateway/http-common.ts](file://src/gateway/http-common.ts#L36-L109)
- [src/gateway/http-auth-helpers.ts](file://src/gateway/http-auth-helpers.ts#L7-L29)
- [src/cli/program/register.subclis.ts](file://src/cli/program/register.subclis.ts#L312-L359)
- [src/plugins/http-registry.ts](file://src/plugins/http-registry.ts#L76-L92)

## 结论
本文档系统化梳理了 OpenClaw 的 WebSocket 控制面、HTTP API 与 CLI 的接口规范与实现要点。通过协议文档与 schema、客户端/服务端握手与帧处理、HTTP 通用层与认证辅助、OpenResponses API、CLI 命令树与路由机制，开发者可快速理解并集成 OpenClaw 的多协议生态。建议在生产环境中严格遵循认证与速率限制策略，利用 SSE 与心跳机制保障实时性与稳定性。

## 附录
- 常见用例
  - 通过 WebSocket 发送控制指令并订阅事件，使用 SSE 获取长时任务输出。
  - 使用 CLI 管理网关、代理与插件，配合 HTTP API 扩展业务路由。
- 客户端实现指南
  - WebSocket：实现 connect.challenge 处理、序列号与心跳维护、幂等请求等待。
  - HTTP：统一使用 http-common.ts 的响应工具，遵循 Bearer 认证与速率限制。
  - CLI：按需注册子命令，使用内置路由匹配与插件 HTTP 路由。
- 调试与监控
  - WebSocket：观察 connect.challenge、hello-ok、tick 与事件序列；记录 lastSeq 与 lastTick。
  - HTTP：启用 Retry-After 与错误日志；监控 SSE 流式输出状态。
  - CLI：使用 --json 输出便于脚本化；结合内置健康检查与诊断命令。