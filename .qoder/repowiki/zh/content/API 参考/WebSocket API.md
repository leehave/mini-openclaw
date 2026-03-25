# WebSocket API

<cite>
**本文引用的文件**
- [message-handler.ts](file://src/gateway/server/ws-connection/message-handler.ts)
- [protocol/index.ts](file://src/gateway/protocol/index.ts)
- [protocol-schemas.ts](file://src/gateway/protocol/schema/protocol-schemas.ts)
- [frames.ts](file://src/gateway/protocol/schema/frames.ts)
- [types.ts](file://src/gateway/protocol/schema/types.ts)
- [health-state.ts](file://src/gateway/server/health-state.ts)
- [close-reason.ts](file://src/gateway/server/close-reason.ts)
- [GatewayWebSocketTestSupport.swift](file://apps/macos/Tests/OpenClawIPCTests/GatewayWebSocketTestSupport.swift)
- [GatewayNodeSessionTests.swift](file://apps/shared/OpenClawKit/Tests/OpenClawKitTests/GatewayNodeSessionTests.swift)
- [client.watchdog.test.ts](file://src/gateway/client.watchdog.test.ts)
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
本文件为 OpenClaw 网关的 WebSocket API 规范文档，覆盖连接建立、认证机制、消息格式、事件类型与实时交互模式。内容基于服务端实现与测试用例，提供协议版本协商、握手流程、请求/响应模型、错误处理、心跳与保活策略，以及客户端实现要点与异常恢复建议。

## 项目结构
WebSocket 协议相关的核心代码位于网关服务端与协议定义模块，并通过测试用例验证握手、事件与会话行为。

```mermaid
graph TB
subgraph "协议定义"
A["protocol/index.ts"]
B["protocol/schema/protocol-schemas.ts"]
C["protocol/schema/frames.ts"]
D["protocol/schema/types.ts"]
end
subgraph "服务端实现"
E["ws-connection/message-handler.ts"]
F["server/health-state.ts"]
G["server/close-reason.ts"]
end
subgraph "客户端测试"
H["GatewayWebSocketTestSupport.swift"]
I["GatewayNodeSessionTests.swift"]
J["client.watchdog.test.ts"]
end
A --> B
A --> C
A --> D
E --> A
E --> F
E --> G
H --> A
I --> A
J --> A
```

图表来源
- [protocol/index.ts](file://src/gateway/protocol/index.ts#L1-L651)
- [protocol-schemas.ts](file://src/gateway/protocol/schema/protocol-schemas.ts#L1-L294)
- [frames.ts](file://src/gateway/protocol/schema/frames.ts#L1-L164)
- [types.ts](file://src/gateway/protocol/schema/types.ts#L1-L30)
- [message-handler.ts](file://src/gateway/server/ws-connection/message-handler.ts#L1-L1216)
- [health-state.ts](file://src/gateway/server/health-state.ts#L1-L86)
- [close-reason.ts](file://src/gateway/server/close-reason.ts#L1-L14)
- [GatewayWebSocketTestSupport.swift](file://apps/macos/Tests/OpenClawIPCTests/GatewayWebSocketTestSupport.swift#L1-L223)
- [GatewayNodeSessionTests.swift](file://apps/shared/OpenClawKit/Tests/OpenClawKitTests/GatewayNodeSessionTests.swift#L1-L292)
- [client.watchdog.test.ts](file://src/gateway/client.watchdog.test.ts#L39-L86)

章节来源
- [protocol/index.ts](file://src/gateway/protocol/index.ts#L1-L651)
- [protocol-schemas.ts](file://src/gateway/protocol/schema/protocol-schemas.ts#L1-L294)
- [frames.ts](file://src/gateway/protocol/schema/frames.ts#L1-L164)
- [types.ts](file://src/gateway/protocol/schema/types.ts#L1-L30)
- [message-handler.ts](file://src/gateway/server/ws-connection/message-handler.ts#L1-L1216)
- [health-state.ts](file://src/gateway/server/health-state.ts#L1-L86)
- [close-reason.ts](file://src/gateway/server/close-reason.ts#L1-L14)
- [GatewayWebSocketTestSupport.swift](file://apps/macos/Tests/OpenClawIPCTests/GatewayWebSocketTestSupport.swift#L1-L223)
- [GatewayNodeSessionTests.swift](file://apps/shared/OpenClawKit/Tests/OpenClawKitTests/GatewayNodeSessionTests.swift#L1-L292)
- [client.watchdog.test.ts](file://src/gateway/client.watchdog.test.ts#L39-L86)

## 核心组件
- 协议版本与帧模型：定义了连接参数、握手响应、请求/响应帧与事件帧的结构，支持最小/最大协议版本协商。
- 握手处理器：负责校验首帧、协议版本、浏览器来源检查、设备身份与令牌验证、配对决策与权限绑定。
- 健康快照与状态版本：在握手完成后返回包含在线列表、健康状态、版本号等的快照。
- 错误与关闭原因：统一的错误形状与关闭原因截断逻辑，确保安全与可诊断性。
- 客户端测试与监控：通过测试用例验证握手挑战、连接确认、事件流与重连时序。

章节来源
- [protocol/index.ts](file://src/gateway/protocol/index.ts#L245-L444)
- [protocol-schemas.ts](file://src/gateway/protocol/schema/protocol-schemas.ts#L293-L294)
- [frames.ts](file://src/gateway/protocol/schema/frames.ts#L20-L164)
- [message-handler.ts](file://src/gateway/server/ws-connection/message-handler.ts#L363-L1216)
- [health-state.ts](file://src/gateway/server/health-state.ts#L17-L47)
- [close-reason.ts](file://src/gateway/server/close-reason.ts#L5-L14)
- [GatewayWebSocketTestSupport.swift](file://apps/macos/Tests/OpenClawIPCTests/GatewayWebSocketTestSupport.swift#L11-L84)
- [GatewayNodeSessionTests.swift](file://apps/shared/OpenClawKit/Tests/OpenClawKitTests/GatewayNodeSessionTests.swift#L14-L139)

## 架构总览
WebSocket API 的交互以“握手—会话—事件/方法调用”为主线，客户端通过 connect 请求发起握手，服务端进行多层校验后返回 hello-ok；随后进入请求/响应与事件广播的双向通信。

```mermaid
sequenceDiagram
participant Client as "客户端"
participant Handler as "握手处理器"
participant Auth as "认证/配对"
participant Policy as "策略/来源检查"
participant Health as "健康快照"
Client->>Handler : "req connect {minProtocol,maxProtocol,client,...}"
Handler->>Policy : "浏览器来源/代理/IP判定"
Policy-->>Handler : "允许/拒绝"
Handler->>Auth : "设备签名/令牌/角色/作用域校验"
Auth-->>Handler : "通过/拒绝"
Handler->>Health : "构建快照/版本"
Health-->>Handler : "快照数据"
Handler-->>Client : "res {ok : true,payload : hello-ok}"
Note over Client,Handler : "握手完成，进入会话期"
```

图表来源
- [message-handler.ts](file://src/gateway/server/ws-connection/message-handler.ts#L392-L1132)
- [health-state.ts](file://src/gateway/server/health-state.ts#L17-L47)
- [protocol/index.ts](file://src/gateway/protocol/index.ts#L165-L166)

章节来源
- [message-handler.ts](file://src/gateway/server/ws-connection/message-handler.ts#L392-L1132)
- [health-state.ts](file://src/gateway/server/health-state.ts#L17-L47)
- [protocol/index.ts](file://src/gateway/protocol/index.ts#L165-L166)

## 详细组件分析

### 消息格式与帧模型
- 帧类型
  - 请求帧：type="req"，携带 id、method、params。
  - 响应帧：type="res"，携带 id、ok、payload 或 error。
  - 事件帧：type="event"，携带 event、payload、可选 seq 与 stateVersion。
- 协议版本：PROTOCOL_VERSION 为 3；握手时客户端需提供 minProtocol/maxProtocol 并与服务端协商。
- 错误形状：包含 code、message、details、retryable、retryAfterMs 等字段。

```mermaid
classDiagram
class RequestFrame {
+string type
+string id
+string method
+any params
}
class ResponseFrame {
+string type
+string id
+boolean ok
+any payload
+ErrorShape error
}
class EventFrame {
+string type
+string event
+any payload
+number seq
+StateVersion stateVersion
}
class HelloOk {
+string type
+number protocol
+ServerInfo server
+Features features
+Snapshot snapshot
+string canvasHostUrl
+AuthInfo auth
+Policy policy
}
class ConnectParams {
+number minProtocol
+number maxProtocol
+Client client
+string[] caps
+string[] commands
+object permissions
+string pathEnv
+string role
+string[] scopes
+Device device
+Auth auth
+string locale
+string userAgent
}
class ErrorShape {
+string code
+string message
+any details
+boolean retryable
+number retryAfterMs
}
RequestFrame <.. ResponseFrame : "匹配 id"
HelloOk ..> Snapshot
HelloOk ..> Policy
HelloOk ..> Features
HelloOk ..> ServerInfo
HelloOk ..> AuthInfo
ConnectParams --> Device
ConnectParams --> Auth
```

图表来源
- [frames.ts](file://src/gateway/protocol/schema/frames.ts#L20-L164)
- [protocol-schemas.ts](file://src/gateway/protocol/schema/protocol-schemas.ts#L158-L291)
- [protocol/index.ts](file://src/gateway/protocol/index.ts#L165-L166)

章节来源
- [frames.ts](file://src/gateway/protocol/schema/frames.ts#L20-L164)
- [protocol-schemas.ts](file://src/gateway/protocol/schema/protocol-schemas.ts#L158-L291)
- [protocol/index.ts](file://src/gateway/protocol/index.ts#L165-L166)

### 握手流程与协议版本协商
- 首帧必须是 type="req" 且 method="connect"，参数由 ConnectParams 校验。
- 服务端解析 minProtocol/maxProtocol，若不包含 PROTOCOL_VERSION 则拒绝并返回 INVALID_REQUEST。
- 浏览器来源检查：根据 Host/Origin 与配置决定是否允许，必要时拒绝。
- 设备身份与签名：校验设备 ID、公钥、签名时间、随机数与签名有效性。
- 认证与配对：令牌/密码/设备令牌校验，未配对设备触发配对流程或直接拒绝。
- 成功后返回 hello-ok，包含协议版本、服务器信息、特性清单、快照、Canvas 能力与策略。

```mermaid
flowchart TD
Start(["收到首帧"]) --> Validate["校验 type/method/参数"]
Validate --> |失败| Reject["发送 res {ok:false,error} 并关闭"]
Validate --> |通过| Proto["协议版本协商"]
Proto --> |不兼容| ProtoErr["发送协议不匹配错误并关闭"]
Proto --> Origin["浏览器来源检查"]
Origin --> |拒绝| OriginErr["发送来源错误并关闭"]
Origin --> Device["设备身份与签名校验"]
Device --> |失败| DevErr["发送设备身份错误并关闭"]
Device --> Auth["令牌/密码/设备令牌校验"]
Auth --> |失败| AuthErr["发送认证错误并关闭"]
Auth --> Pair["配对决策含静默本地配对"]
Pair --> |需要配对| PairReq["发送配对请求并关闭"]
Pair --> Ok["生成 hello-ok 并设置会话状态"]
Reject --> End(["结束"])
ProtoErr --> End
OriginErr --> End
DevErr --> End
AuthErr --> End
PairReq --> End
Ok --> End
```

图表来源
- [message-handler.ts](file://src/gateway/server/ws-connection/message-handler.ts#L392-L1132)
- [protocol/index.ts](file://src/gateway/protocol/index.ts#L251-L252)
- [protocol-schemas.ts](file://src/gateway/protocol/schema/protocol-schemas.ts#L293-L294)

章节来源
- [message-handler.ts](file://src/gateway/server/ws-connection/message-handler.ts#L392-L1132)
- [protocol/index.ts](file://src/gateway/protocol/index.ts#L251-L252)
- [protocol-schemas.ts](file://src/gateway/protocol/schema/protocol-schemas.ts#L293-L294)

### 方法调用与请求/响应模式
- 握手完成后，仅接受 type="req" 的帧；非法帧将返回 INVALID_REQUEST 错误。
- 服务端通过统一的请求处理器分发到具体方法，响应时携带 id 对齐。
- 对于越权调用，采用“重复未授权请求防护”，严重时主动关闭连接。

```mermaid
sequenceDiagram
participant Client as "客户端"
participant Handler as "消息处理器"
participant Dispatcher as "请求分发器"
Client->>Handler : "req {id,method,params}"
Handler->>Handler : "validateRequestFrame()"
Handler->>Dispatcher : "handleGatewayRequest(req)"
Dispatcher-->>Handler : "结果/错误"
Handler-->>Client : "res {id,ok,payload/error}"
```

图表来源
- [message-handler.ts](file://src/gateway/server/ws-connection/message-handler.ts#L1134-L1206)
- [protocol/index.ts](file://src/gateway/protocol/index.ts#L252-L252)

章节来源
- [message-handler.ts](file://src/gateway/server/ws-connection/message-handler.ts#L1134-L1206)
- [protocol/index.ts](file://src/gateway/protocol/index.ts#L252-L252)

### 事件类型与实时交互
- 事件帧包含 event 字段与可选 payload；可选 seq 与 stateVersion 支持顺序与状态一致性。
- 常见事件包括心跳 tick、关机 shutdown、设备配对请求/解决等。
- 服务端在握手成功后广播设备配对相关事件，客户端据此更新状态。

```mermaid
classDiagram
class EventFrame {
+string type
+string event
+any payload
+number seq
+StateVersion stateVersion
}
class TickEvent {
+number ts
}
class ShutdownEvent {
+string reason
+number restartExpectedMs
}
EventFrame <|-- TickEvent
EventFrame <|-- ShutdownEvent
```

图表来源
- [frames.ts](file://src/gateway/protocol/schema/frames.ts#L5-L18)
- [protocol/index.ts](file://src/gateway/protocol/index.ts#L197-L222)

章节来源
- [frames.ts](file://src/gateway/protocol/schema/frames.ts#L5-L18)
- [protocol/index.ts](file://src/gateway/protocol/index.ts#L197-L222)

### 心跳机制与保活
- 服务端在 hello-ok 中下发策略 policy，包含 tickIntervalMs。
- 客户端应按策略周期发送心跳；测试用例验证缺失心跳导致的超时关闭。
- watchdog 在心跳超时或策略违规时触发关闭（如 4000/tick timeout 或 1008/policy violation）。

```mermaid
flowchart TD
Hello["收到 hello-ok 包含 tickIntervalMs"] --> Loop["按间隔发送心跳"]
Loop --> OnTick{"收到心跳/事件"}
OnTick --> |正常| Loop
OnTick --> |超时| Close["关闭连接(4000/tick timeout 或 1008)"]
```

图表来源
- [message-handler.ts](file://src/gateway/server/ws-connection/message-handler.ts#L1049-L1053)
- [client.watchdog.test.ts](file://src/gateway/client.watchdog.test.ts#L39-L86)

章节来源
- [message-handler.ts](file://src/gateway/server/ws-connection/message-handler.ts#L1049-L1053)
- [client.watchdog.test.ts](file://src/gateway/client.watchdog.test.ts#L39-L86)

### 错误处理与关闭原因
- 统一错误形状包含 code、message、details、retryable、retryAfterMs。
- 关闭原因会被截断，避免过长文本；常见原因包括协议不匹配、来源不允许、设备身份无效、未配对等。

章节来源
- [frames.ts](file://src/gateway/protocol/schema/frames.ts#L114-L123)
- [close-reason.ts](file://src/gateway/server/close-reason.ts#L5-L14)
- [message-handler.ts](file://src/gateway/server/ws-connection/message-handler.ts#L407-L432)

### 客户端实现要点与异常恢复
- 首帧必须为 connect 请求，包含 minProtocol/maxProtocol、client 信息、可选 device/auth/scopes 等。
- 成功握手后，客户端应：
  - 解析 hello-ok，记录协议版本、特性清单、快照与策略。
  - 根据策略定时发送心跳。
  - 处理事件帧（如 connect.challenge、心跳、关机等）。
  - 实现重连与 seqGap 探测，在断线重连后发出合成的 seqGap 事件。
- 测试用例展示了挑战/确认数据包与任务生命周期管理。

章节来源
- [GatewayWebSocketTestSupport.swift](file://apps/macos/Tests/OpenClawIPCTests/GatewayWebSocketTestSupport.swift#L11-L84)
- [GatewayNodeSessionTests.swift](file://apps/shared/OpenClawKit/Tests/OpenClawKitTests/GatewayNodeSessionTests.swift#L14-L139)

## 依赖关系分析
- 协议层：通过 Ajv 编译各 Schema，提供运行时校验与错误格式化。
- 握手处理器：依赖协议层校验、认证模块、配对模块、健康快照与日志模块。
- 客户端测试：模拟握手挑战、连接确认与事件接收，验证会话生命周期。

```mermaid
graph LR
Ajv["Ajv 校验"] --> Validate["validate* 函数"]
Validate --> Frames["Request/Response/Event Frame"]
Frames --> Handler["握手处理器"]
Handler --> Auth["认证/配对"]
Handler --> Health["健康快照"]
Handler --> Close["关闭原因截断"]
Tests["客户端测试"] --> Frames
```

图表来源
- [protocol/index.ts](file://src/gateway/protocol/index.ts#L245-L444)
- [message-handler.ts](file://src/gateway/server/ws-connection/message-handler.ts#L363-L1216)
- [GatewayWebSocketTestSupport.swift](file://apps/macos/Tests/OpenClawIPCTests/GatewayWebSocketTestSupport.swift#L11-L84)

章节来源
- [protocol/index.ts](file://src/gateway/protocol/index.ts#L245-L444)
- [message-handler.ts](file://src/gateway/server/ws-connection/message-handler.ts#L363-L1216)
- [GatewayWebSocketTestSupport.swift](file://apps/macos/Tests/OpenClawIPCTests/GatewayWebSocketTestSupport.swift#L11-L84)

## 性能考量
- 最大负载与缓冲：hello-ok 中的 policy.maxPayload 与 maxBufferedBytes 限制单帧与缓冲上限，客户端应遵守。
- 心跳间隔：tickIntervalMs 决定保活频率，过短增加网络压力，过长可能被中间件中断；建议按策略动态调整。
- 版本协商：确保客户端与服务端协议版本一致，避免频繁握手失败与重试开销。

章节来源
- [message-handler.ts](file://src/gateway/server/ws-connection/message-handler.ts#L1049-L1053)
- [protocol/index.ts](file://src/gateway/protocol/index.ts#L165-L166)

## 故障排查指南
- 握手失败
  - 协议不匹配：检查 min/maxProtocol 是否包含 PROTOCOL_VERSION。
  - 来源不允许：核对 Host/Origin 与 allowedOrigins 配置。
  - 设备身份无效：确认签名时间、随机数、公钥与签名。
  - 未配对：遵循配对流程或使用允许静默本地配对的场景。
- 请求失败
  - 非法请求帧：检查 type/method/id/params 结构。
  - 越权调用：检查角色与作用域是否满足要求。
- 连接关闭
  - 心跳超时：确认心跳周期与策略一致。
  - 策略违规：检查 payload 大小与缓冲阈值。

章节来源
- [message-handler.ts](file://src/gateway/server/ws-connection/message-handler.ts#L407-L432)
- [message-handler.ts](file://src/gateway/server/ws-connection/message-handler.ts#L1134-L1206)
- [client.watchdog.test.ts](file://src/gateway/client.watchdog.test.ts#L39-L86)

## 结论
OpenClaw 的 WebSocket API 以严格的协议版本协商与多层安全校验为基础，提供清晰的请求/响应与事件模型。通过策略化的保活与错误处理，结合客户端侧的重连与事件探测，可实现稳定可靠的实时交互。建议客户端严格遵循协议与策略，合理处理配对与权限变更，确保连接的持续可用。

## 附录
- 协议版本：PROTOCOL_VERSION = 3
- 首帧类型：req connect
- 响应类型：res {ok,payload|error}
- 事件类型：event {event,payload,seq,stateVersion}
- 心跳策略：hello-ok.policy.tickIntervalMs
- 关闭原因截断：最多 120 字节

章节来源
- [protocol-schemas.ts](file://src/gateway/protocol/schema/protocol-schemas.ts#L293-L294)
- [frames.ts](file://src/gateway/protocol/schema/frames.ts#L125-L155)
- [message-handler.ts](file://src/gateway/server/ws-connection/message-handler.ts#L1049-L1053)
- [close-reason.ts](file://src/gateway/server/close-reason.ts#L5-L14)