# WebSocket 协议实现

<cite>
**本文档引用的文件**
- [docs/gateway/protocol.md](file://docs/gateway/protocol.md)
- [src/gateway/protocol/schema/protocol-schemas.ts](file://src/gateway/protocol/schema/protocol-schemas.ts)
- [src/gateway/protocol/schema/frames.ts](file://src/gateway/protocol/schema/frames.ts)
- [src/gateway/protocol/schema/devices.ts](file://src/gateway/protocol/schema/devices.ts)
- [src/gateway/protocol/index.ts](file://src/gateway/protocol/index.ts)
- [src/gateway/client.ts](file://src/gateway/client.ts)
- [src/gateway/server/ws-connection/message-handler.ts](file://src/gateway/server/ws-connection/message-handler.ts)
- [src/gateway/server-constants.ts](file://src/gateway/server-constants.ts)
- [src/gateway/server.auth.default-token.suite.ts](file://src/gateway/server.auth.default-token.suite.ts)
- [apps/macos/Tests/OpenClawIPCTests/GatewayWebSocketTestSupport.swift](file://apps/macos/Tests/OpenClawIPCTests/GatewayWebSocketTestSupport.swift)
- [src/gateway/client.watchdog.test.ts](file://src/gateway/client.watchdog.test.ts)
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
本文件系统性梳理 OpenClaw 网关的 WebSocket 协议实现，覆盖连接建立、消息传输、断开流程；协议版本管理、帧格式与序列化机制；连接认证、心跳检测与重连策略；协议规范、消息类型定义与错误码说明；并提供客户端连接示例、消息处理流程与性能优化建议。面向网络编程与协议开发人员。

## WebSocket 协议实现
围绕 WebSocket 协议的关键目录与文件：
- 协议规范与模式：docs/gateway/protocol.md、src/gateway/protocol/schema/*.ts
- 客户端实现：src/gateway/client.ts
- 服务端握手与消息处理：src/gateway/server/ws-connection/message-handler.ts
- 帧与校验：src/gateway/protocol/index.ts、src/gateway/protocol/schema/frames.ts
- 服务器常量：src/gateway/server-constants.ts
- 测试用例与示例：src/gateway/server.auth.default-token.suite.ts、apps/macos/Tests/OpenClawIPCTests/GatewayWebSocketTestSupport.swift、src/gateway/client.watchdog.test.ts

```mermaid
graph TB
subgraph "协议规范"
A["docs/gateway/protocol.md"]
B["src/gateway/protocol/schema/protocol-schemas.ts"]
C["src/gateway/protocol/schema/frames.ts"]
D["src/gateway/protocol/schema/devices.ts"]
end
subgraph "客户端"
E["src/gateway/client.ts"]
end
subgraph "服务端"
F["src/gateway/server/ws-connection/message-handler.ts"]
G["src/gateway/server-constants.ts"]
end
A --> B
B --> C
B --> D
C --> E
C --> F
E --> F
G --> F
```

**图表来源**
- [docs/gateway/protocol.md](file://docs/gateway/protocol.md#L1-L261)
- [src/gateway/protocol/schema/protocol-schemas.ts](file://src/gateway/protocol/schema/protocol-schemas.ts#L1-L294)
- [src/gateway/protocol/schema/frames.ts](file://src/gateway/protocol/schema/frames.ts#L1-L164)
- [src/gateway/protocol/schema/devices.ts](file://src/gateway/protocol/schema/devices.ts#L1-L68)
- [src/gateway/client.ts](file://src/gateway/client.ts#L1-L531)
- [src/gateway/server/ws-connection/message-handler.ts](file://src/gateway/server/ws-connection/message-handler.ts#L1-L800)
- [src/gateway/server-constants.ts](file://src/gateway/server-constants.ts#L1-L37)

**章节来源**
- [docs/gateway/protocol.md](file://docs/gateway/protocol.md#L1-L261)
- [src/gateway/protocol/schema/protocol-schemas.ts](file://src/gateway/protocol/schema/protocol-schemas.ts#L1-L294)
- [src/gateway/protocol/schema/frames.ts](file://src/gateway/protocol/schema/frames.ts#L1-L164)
- [src/gateway/protocol/schema/devices.ts](file://src/gateway/protocol/schema/devices.ts#L1-L68)
- [src/gateway/client.ts](file://src/gateway/client.ts#L1-L531)
- [src/gateway/server/ws-connection/message-handler.ts](file://src/gateway/server/ws-connection/message-handler.ts#L1-L800)
- [src/gateway/server-constants.ts](file://src/gateway/server-constants.ts#L1-L37)

## 核心组件
- 协议版本与帧模型
  - 版本号：PROTOCOL_VERSION = 3（协议版本在模式中集中定义）
  - 帧类型：请求(req)、响应(res)、事件(event)，统一通过网关帧联合类型进行强类型约束
- 客户端 GatewayClient
  - 负责握手挑战、设备签名、连接参数构造、请求/响应处理、事件分发、心跳监控与指数退避重连
- 服务端握手处理器
  - 验证首帧为 connect 请求、协议版本协商、角色与作用域解析、浏览器来源检查、设备身份验证与配对策略、鉴权决策与配对升级审计
- 序列化与校验
  - 使用 TypeBox 定义模式，AJV 编译为运行时校验器，确保消息结构与字段约束一致

**章节来源**
- [src/gateway/protocol/schema/protocol-schemas.ts](file://src/gateway/protocol/schema/protocol-schemas.ts#L293-L294)
- [src/gateway/protocol/schema/frames.ts](file://src/gateway/protocol/schema/frames.ts#L20-L164)
- [src/gateway/protocol/index.ts](file://src/gateway/protocol/index.ts#L1-L651)
- [src/gateway/client.ts](file://src/gateway/client.ts#L86-L531)
- [src/gateway/server/ws-connection/message-handler.ts](file://src/gateway/server/ws-connection/message-handler.ts#L363-L800)

## 架构总览
下图展示从客户端到服务端的完整握手与消息流转路径，包括版本协商、鉴权、配对与心跳监控。

```mermaid
sequenceDiagram
participant C as "客户端"
participant S as "服务端"
participant V as "校验器(AJV)"
participant A as "鉴权/配对策略"
C->>S : "WebSocket 握手"
S-->>C : "connect.challenge(nonce, ts)"
C->>C : "构造 ConnectParams(含 minProtocol/maxProtocol, role, scopes, device, auth)"
C->>S : "req connect(params)"
S->>V : "validateRequestFrame + validateConnectParams"
V-->>S : "校验结果"
S->>A : "解析角色/作用域, 检查来源, 设备签名与配对策略"
A-->>S : "鉴权结果/配对决策"
S-->>C : "res { type : 'hello-ok', protocol, policy{tickIntervalMs}, auth? }"
S-->>C : "event tick(ts)"
C->>C : "启动心跳监视器(lastTick)"
C->>S : "req 方法调用"
S-->>C : "res 或 event"
C->>C : "收到 event tick 更新 lastTick"
```

**图表来源**
- [src/gateway/client.ts](file://src/gateway/client.ts#L173-L358)
- [src/gateway/server/ws-connection/message-handler.ts](file://src/gateway/server/ws-connection/message-handler.ts#L363-L790)
- [src/gateway/protocol/index.ts](file://src/gateway/protocol/index.ts#L245-L444)
- [src/gateway/protocol/schema/frames.ts](file://src/gateway/protocol/schema/frames.ts#L20-L112)

**章节来源**
- [src/gateway/client.ts](file://src/gateway/client.ts#L173-L358)
- [src/gateway/server/ws-connection/message-handler.ts](file://src/gateway/server/ws-connection/message-handler.ts#L363-L790)
- [src/gateway/protocol/index.ts](file://src/gateway/protocol/index.ts#L245-L444)
- [src/gateway/protocol/schema/frames.ts](file://src/gateway/protocol/schema/frames.ts#L20-L112)

## 详细组件分析

### 协议版本管理与协商
- 版本常量：PROTOCOL_VERSION = 3，集中于协议模式定义文件
- 协商规则：客户端发送 minProtocol/maxProtocol，服务端要求 maxProtocol ≥ 当前版本且 minProtocol ≤ 当前版本，否则拒绝握手并返回协议不匹配错误
- 兼容性：旧客户端可使用较低版本范围，但需满足服务端当前版本边界

```mermaid
flowchart TD
Start(["开始握手"]) --> ReadParams["读取 ConnectParams.minProtocol / maxProtocol"]
ReadParams --> CheckRange{"maxProtocol ≥ 当前版本<br/>且 minProtocol ≤ 当前版本?"}
CheckRange --> |是| Accept["接受连接"]
CheckRange --> |否| Reject["拒绝: 协议不匹配"]
Accept --> End(["完成"])
Reject --> End
```

**图表来源**
- [src/gateway/protocol/schema/protocol-schemas.ts](file://src/gateway/protocol/schema/protocol-schemas.ts#L293-L294)
- [src/gateway/server/ws-connection/message-handler.ts](file://src/gateway/server/ws-connection/message-handler.ts#L462-L478)

**章节来源**
- [src/gateway/protocol/schema/protocol-schemas.ts](file://src/gateway/protocol/schema/protocol-schemas.ts#L293-L294)
- [src/gateway/server/ws-connection/message-handler.ts](file://src/gateway/server/ws-connection/message-handler.ts#L462-L478)
- [src/gateway/server.auth.default-token.suite.ts](file://src/gateway/server.auth.default-token.suite.ts#L301-L313)

### 帧格式与序列化
- 帧类型
  - 请求帧：{ type:"req", id, method, params? }
  - 响应帧：{ type:"res", id, ok, payload?, error? }
  - 事件帧：{ type:"event", event, payload?, seq?, stateVersion? }
- 强类型模型：通过 TypeBox 定义 Schema，并由 AJV 编译为运行时校验器，统一导出用于客户端与服务端
- 错误形状：{ code, message, details?, retryable?, retryAfterMs? }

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
class ErrorShape {
+string code
+string message
+any details
+boolean retryable
+number retryAfterMs
}
RequestFrame --> ErrorShape : "可能携带"
ResponseFrame --> ErrorShape : "可能携带"
```

**图表来源**
- [src/gateway/protocol/schema/frames.ts](file://src/gateway/protocol/schema/frames.ts#L125-L164)
- [src/gateway/protocol/schema/frames.ts](file://src/gateway/protocol/schema/frames.ts#L114-L123)

**章节来源**
- [src/gateway/protocol/schema/frames.ts](file://src/gateway/protocol/schema/frames.ts#L125-L164)
- [src/gateway/protocol/schema/frames.ts](file://src/gateway/protocol/schema/frames.ts#L114-L123)
- [src/gateway/protocol/index.ts](file://src/gateway/protocol/index.ts#L245-L444)

### 连接认证与设备配对
- 握手挑战：服务端先下发 connect.challenge，包含 nonce 与时间戳
- 客户端签名：客户端基于服务端 nonce 构造签名负载，发送至服务端
- 设备身份：所有连接必须携带 device 字段（包含 id/publicKey/signature/signedAt/nonce），服务端校验指纹、时间戳、nonce 与签名版本
- 角色与作用域：connect.params.role 与 scopes 在握手阶段声明，服务端默认空数组即无权限
- 来源检查：浏览器场景下进行 Origin 校验，支持 Host 头回退的安全开关
- 鉴权策略：支持共享令牌/密码与设备令牌两种方式；设备令牌颁发后可持久化以供后续连接复用

```mermaid
flowchart TD
A["接收 connect.challenge"] --> B["生成 device 签名(含 nonce)"]
B --> C["发送 connect 请求(含 role/scopes/device/auth)"]
C --> D{"校验设备签名/指纹/nonce/时间戳"}
D --> |通过| E["解析角色/作用域, 来源检查"]
E --> F{"鉴权通过?"}
F --> |是| G["颁发 hello-ok(含 policy, 可选 auth.deviceToken)"]
F --> |否| H["返回 INVALID_REQUEST 并关闭"]
```

**图表来源**
- [src/gateway/client.ts](file://src/gateway/client.ts#L235-L358)
- [src/gateway/server/ws-connection/message-handler.ts](file://src/gateway/server/ws-connection/message-handler.ts#L392-L790)
- [src/gateway/protocol/schema/frames.ts](file://src/gateway/protocol/schema/frames.ts#L43-L69)

**章节来源**
- [src/gateway/client.ts](file://src/gateway/client.ts#L235-L358)
- [src/gateway/server/ws-connection/message-handler.ts](file://src/gateway/server/ws-connection/message-handler.ts#L392-L790)
- [src/gateway/protocol/schema/frames.ts](file://src/gateway/protocol/schema/frames.ts#L43-L69)

### 心跳检测与保活
- 服务端策略：hello-ok 中包含 policy.tickIntervalMs，客户端据此启动心跳监视器
- 客户端行为：收到 event tick 后更新 lastTick；若超过 2× tickIntervalMs 未收到心跳，主动关闭连接（代码 4000）
- 服务器常量：心跳间隔默认 30 秒，握手超时默认 10 秒，最大载荷与缓冲限制在服务器侧统一配置

```mermaid
sequenceDiagram
participant C as "客户端"
participant S as "服务端"
C->>S : "connect 成功, 收到 hello-ok(policy.tickIntervalMs)"
loop 每隔 tickIntervalMs
S-->>C : "event tick(ts)"
C->>C : "lastTick = now()"
end
alt 超过 2×tickIntervalMs 未收到 tick
C->>C : "关闭(4000 : tick timeout)"
end
```

**图表来源**
- [src/gateway/client.ts](file://src/gateway/client.ts#L340-L346)
- [src/gateway/client.ts](file://src/gateway/client.ts#L453-L475)
- [src/gateway/server-constants.ts](file://src/gateway/server-constants.ts#L33-L34)

**章节来源**
- [src/gateway/client.ts](file://src/gateway/client.ts#L340-L346)
- [src/gateway/client.ts](file://src/gateway/client.ts#L453-L475)
- [src/gateway/server-constants.ts](file://src/gateway/server-constants.ts#L33-L34)
- [src/gateway/client.watchdog.test.ts](file://src/gateway/client.watchdog.test.ts#L39-L86)

### 断开与重连策略
- 关闭原因：服务端/客户端根据策略设置关闭原因与代码
- 客户端重连：发生异常或非正常关闭时，按指数退避（上限 30 秒）重连；清理心跳定时器，刷新待处理请求
- 设备令牌失效：当因设备令牌不匹配导致关闭时，清理本地缓存并提示重新配对

```mermaid
flowchart TD
Start(["连接断开"]) --> CheckCode{"是否 policy-violation 或设备令牌不匹配?"}
CheckCode --> |是| Cleanup["清理设备令牌/配对缓存"]
CheckCode --> |否| Skip["保持现状"]
Cleanup --> Backoff["指数退避(<=30s)"]
Skip --> Backoff
Backoff --> Reconnect["重新连接"]
Reconnect --> End(["完成"])
```

**图表来源**
- [src/gateway/client.ts](file://src/gateway/client.ts#L185-L233)
- [src/gateway/client.ts](file://src/gateway/client.ts#L433-L444)

**章节来源**
- [src/gateway/client.ts](file://src/gateway/client.ts#L185-L233)
- [src/gateway/client.ts](file://src/gateway/client.ts#L433-L444)

### 消息处理流程（客户端）
- 解析消息：区分事件帧与响应帧，事件帧触发回调，响应帧根据 id 匹配并 resolve/reject
- 请求发送：构造 req 帧并通过 validateRequestFrame 校验后发送
- 顺序与间隙：记录事件序号 seq，检测期望与实际之间的间隙并上报

```mermaid
flowchart TD
In(["收到消息(JSON)"]) --> Parse["JSON.parse"]
Parse --> IsEvent{"是否事件帧?"}
IsEvent --> |是| OnEvent["onEvent(evt)"]
IsEvent --> |否| IsResp{"是否响应帧?"}
IsResp --> |是| Match["按 id 匹配 Pending"]
Match --> Ok{"ok ?"}
Ok --> |是| Resolve["resolve(payload)"]
Ok --> |否| Reject["reject(error)"]
IsResp --> |否| Ignore["忽略/记录日志"]
```

**图表来源**
- [src/gateway/client.ts](file://src/gateway/client.ts#L360-L411)
- [src/gateway/protocol/index.ts](file://src/gateway/protocol/index.ts#L252-L254)

**章节来源**
- [src/gateway/client.ts](file://src/gateway/client.ts#L360-L411)
- [src/gateway/protocol/index.ts](file://src/gateway/protocol/index.ts#L252-L254)

### 协议规范与示例
- 文档规范：协议文档定义了握手、帧格式、角色与作用域、能力声明、版本管理与认证等要点
- 示例数据：文档提供了 connect.challenge、connect 请求与 hello-ok 的示例 JSON，便于客户端实现对照

**章节来源**
- [docs/gateway/protocol.md](file://docs/gateway/protocol.md#L24-L125)
- [docs/gateway/protocol.md](file://docs/gateway/protocol.md#L191-L261)

### 错误码与诊断
- 错误码集合：INVALID_REQUEST、NOT_PAIRED、NOT_LINKED、AGENT_TIMEOUT、UNAVAILABLE 等
- 错误形状：包含 code、message、details、retryable、retryAfterMs 等字段
- 设备认证迁移诊断：文档列举了常见迁移失败的错误详情与原因，帮助旧客户端平滑过渡

**章节来源**
- [src/gateway/protocol/schema/error-codes.ts](file://src/gateway/protocol/schema/error-codes.ts#L3-L23)
- [docs/gateway/protocol.md](file://docs/gateway/protocol.md#L224-L249)

## 依赖关系分析
- 客户端依赖
  - 协议模式与校验器：src/gateway/protocol/index.ts 导出各 Schema 的 AJV 校验函数
  - 服务器常量：客户端使用 policy.tickIntervalMs 初始化心跳监视
- 服务端依赖
  - 协议模式与校验器：用于校验首帧与 connect 参数
  - 设备配对与鉴权模块：解析鉴权状态与决策
  - 健康与快照：构建 hello-ok 中的 snapshot 与 server 信息

```mermaid
graph LR
P["protocol/index.ts(AJV校验)"] --> CL["client.ts"]
P --> SV["server/ws-connection/message-handler.ts"]
SC["server-constants.ts"] --> CL
SC --> SV
DEV["protocol/schema/devices.ts"] --> SV
```

**图表来源**
- [src/gateway/protocol/index.ts](file://src/gateway/protocol/index.ts#L245-L444)
- [src/gateway/client.ts](file://src/gateway/client.ts#L1-L531)
- [src/gateway/server/ws-connection/message-handler.ts](file://src/gateway/server/ws-connection/message-handler.ts#L1-L800)
- [src/gateway/server-constants.ts](file://src/gateway/server-constants.ts#L1-L37)
- [src/gateway/protocol/schema/devices.ts](file://src/gateway/protocol/schema/devices.ts#L1-L68)

**章节来源**
- [src/gateway/protocol/index.ts](file://src/gateway/protocol/index.ts#L245-L444)
- [src/gateway/client.ts](file://src/gateway/client.ts#L1-L531)
- [src/gateway/server/ws-connection/message-handler.ts](file://src/gateway/server/ws-connection/message-handler.ts#L1-L800)
- [src/gateway/server-constants.ts](file://src/gateway/server-constants.ts#L1-L37)
- [src/gateway/protocol/schema/devices.ts](file://src/gateway/protocol/schema/devices.ts#L1-L68)

## 性能考量
- 最大载荷与缓冲：服务器与客户端均设置 25MB 最大载荷，避免高分辨率画面/屏幕快照被断开
- 心跳间隔：默认 30 秒，可根据网络环境调整；客户端最小监视间隔可配置
- 事件去重：服务器侧存在去重 TTL 与上限，减少重复事件影响
- 日志与健康：健康快照与版本号增量有助于快速定位状态问题

**章节来源**
- [src/gateway/server-constants.ts](file://src/gateway/server-constants.ts#L1-L37)
- [src/gateway/client.ts](file://src/gateway/client.ts#L340-L346)

## 故障排查指南
- 握手失败
  - 非 connect 首帧：服务端直接拒绝并关闭
  - 协议不匹配：客户端 min/max 与服务端版本不相交
  - 设备签名/指纹/nonce/时间戳校验失败：检查客户端是否正确等待 challenge 并按 v2/v3 签名
- 认证失败
  - 来源不允许：检查浏览器 Origin 校验与 Host 头回退配置
  - 设备令牌不匹配：客户端清理本地设备令牌缓存并重新配对
- 心跳超时
  - 客户端未收到 tick 超过 2×tickIntervalMs：检查网络稳定性与服务器负载
- 重连异常
  - 指数退避：确认退避上限与最小监视间隔配置合理

**章节来源**
- [src/gateway/server.auth.default-token.suite.ts](file://src/gateway/server.auth.default-token.suite.ts#L301-L330)
- [src/gateway/server/ws-connection/message-handler.ts](file://src/gateway/server/ws-connection/message-handler.ts#L392-L478)
- [src/gateway/client.ts](file://src/gateway/client.ts#L185-L233)
- [src/gateway/client.watchdog.test.ts](file://src/gateway/client.watchdog.test.ts#L39-L86)

## 结论
该 WebSocket 协议实现以强类型模式与 AJV 校验为基础，结合严格的握手与鉴权流程、明确的心跳与保活策略，以及完善的错误码与诊断信息，形成了稳定、可演进且易于维护的控制面与节点传输通道。客户端与服务端在版本协商、设备配对与心跳监控上协同工作，确保在复杂网络环境下仍能保持可靠通信。

## 附录
- 客户端连接示例参考
  - 文档中的 connect.challenge、connect 请求与 hello-ok 示例 JSON
- 服务器侧测试参考
  - 默认令牌认证套件与 macOS 测试工具类，可用于验证握手与策略行为

**章节来源**
- [docs/gateway/protocol.md](file://docs/gateway/protocol.md#L24-L125)
- [apps/macos/Tests/OpenClawIPCTests/GatewayWebSocketTestSupport.swift](file://apps/macos/Tests/OpenClawIPCTests/GatewayWebSocketTestSupport.swift#L31-L71)
- [src/gateway/server.auth.default-token.suite.ts](file://src/gateway/server.auth.default-token.suite.ts#L301-L330)