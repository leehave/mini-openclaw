# iOS 应用架构

<cite>
**本文引用的文件**
- [apps/ios/README.md](file://apps/ios/README.md)
- [apps/ios/project.yml](file://apps/ios/project.yml)
- [apps/ios/Sources/OpenClawApp.swift](file://apps/ios/Sources/OpenClawApp.swift)
- [apps/ios/Sources/RootView.swift](file://apps/ios/Sources/RootView.swift)
- [apps/ios/Sources/RootCanvas.swift](file://apps/ios/Sources/RootCanvas.swift)
- [apps/ios/Sources/RootTabs.swift](file://apps/ios/Sources/RootTabs.swift)
- [apps/ios/Sources/Model/NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift)
- [apps/ios/Sources/Model/NodeAppModel+Canvas.swift](file://apps/ios/Sources/Model/NodeAppModel+Canvas.swift)
- [apps/ios/Sources/Gateway/GatewayConnectionController.swift](file://apps/ios/Sources/Gateway/GatewayConnectionController.swift)
- [apps/ios/Sources/Chat/IOSGatewayChatTransport.swift](file://apps/ios/Sources/Chat/IOSGatewayChatTransport.swift)
- [apps/ios/Sources/Capabilities/NodeCapabilityRouter.swift](file://apps/ios/Sources/Capabilities/NodeCapabilityRouter.swift)
- [apps/ios/Sources/Services/NodeServiceProtocols.swift](file://apps/ios/Sources/Services/NodeServiceProtocols.swift)
</cite>

## 目录
1. [简介](#简介)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖分析](#依赖分析)
7. [性能考虑](#性能考虑)
8. [故障排查指南](#故障排查指南)
9. [结论](#结论)
10. [附录](#附录)

## 简介
本文件面向 iOS 应用架构，系统性阐述 OpenClaw iOS 节点应用的整体设计：应用组件结构、核心模块划分、数据流向与状态管理；详述应用启动流程、初始化过程与生命周期管理；解释应用与网关之间的通信架构（含 WebSocket 连接建立、消息序列化与错误处理）；并提供代码组织结构、模块依赖关系与构建配置说明，以及调试技巧、性能监控与内存管理最佳实践。

## 项目结构
iOS 应用位于 apps/ios 目录，采用 Swift 包与 XcodeGen 工程生成方式组织。工程由主应用、扩展（分享扩展、小组件、WatchApp）、测试目标等组成，并通过 Swift 包依赖共享库 OpenClawKit 与 Swabble。

- 关键目录与文件
  - Sources：应用源码，按功能域分层（Gateway、Chat、Model、Services、Capabilities、设备能力等）
  - ShareExtension、ActivityWidget、WatchApp：系统扩展
  - Tests：单元测试与逻辑测试
  - project.yml：Xcode 工程定义，包含目标、依赖、构建脚本、Info.plist 属性等
  - README.md：开发与部署说明、APNs 期望、已知问题与调试清单

```mermaid
graph TB
subgraph "iOS 应用"
A["OpenClaw(应用)"]
B["OpenClawShareExtension(分享扩展)"]
C["OpenClawActivityWidget(小组件)"]
D["OpenClawWatchApp(WatchApp)"]
E["OpenClawWatchExtension(Watch 扩展)"]
end
subgraph "包依赖"
K1["OpenClawKit"]
K2["OpenClawChatUI"]
K3["OpenClawProtocol"]
K4["SwabbleKit"]
end
A --> B
A --> C
A --> D
D --> E
A --> K1
A --> K2
A --> K3
A --> K4
```

图表来源
- [apps/ios/project.yml](file://apps/ios/project.yml#L38-L60)
- [apps/ios/project.yml](file://apps/ios/project.yml#L14-L18)

章节来源
- [apps/ios/README.md](file://apps/ios/README.md#L1-L142)
- [apps/ios/project.yml](file://apps/ios/project.yml#L1-L324)

## 核心组件
- 应用入口与生命周期
  - OpenClawApp：应用入口，负责安装未捕获异常日志、引导 NodeAppModel 与 GatewayConnectionController 的初始化与注入，处理深链入与场景状态变化。
  - OpenClawAppDelegate：UIApplicationDelegate 实现，注册远程通知、处理静默推送唤醒、调度后台刷新任务、桥接手表提示动作到 NodeAppModel。
- 状态与视图
  - NodeAppModel：应用状态中枢，维护网关连接、会话、设备能力、位置/相机/屏幕/语音等服务，协调健康检查、后台重连抑制、前台恢复等。
  - RootCanvas/RootTabs：根视图容器，承载 Canvas 内容、聊天、设置、快速设置与引导流程，响应场景状态变化与用户交互。
- 网关连接与通信
  - GatewayConnectionController：发现与连接网关，处理信任提示、自动重连、服务解析、TLS 指纹校验与连接参数构建。
  - IOSGatewayChatTransport：基于 GatewayNodeSession 的聊天传输适配器，封装 chat.* RPC 与事件订阅。
- 能力路由与服务协议
  - NodeCapabilityRouter：节点命令路由，将 node.invoke 请求分发至具体能力处理器。
  - NodeServiceProtocols：设备能力服务协议族，统一相机、屏幕录制、位置、联系人、日历、提醒、运动、手表消息等接口。

章节来源
- [apps/ios/Sources/OpenClawApp.swift](file://apps/ios/Sources/OpenClawApp.swift#L492-L542)
- [apps/ios/Sources/RootCanvas.swift](file://apps/ios/Sources/RootCanvas.swift#L4-L275)
- [apps/ios/Sources/RootTabs.swift](file://apps/ios/Sources/RootTabs.swift#L1-L91)
- [apps/ios/Sources/Model/NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L47-L500)
- [apps/ios/Sources/Gateway/GatewayConnectionController.swift](file://apps/ios/Sources/Gateway/GatewayConnectionController.swift#L20-L120)
- [apps/ios/Sources/Chat/IOSGatewayChatTransport.swift](file://apps/ios/Sources/Chat/IOSGatewayChatTransport.swift#L7-L143)
- [apps/ios/Sources/Capabilities/NodeCapabilityRouter.swift](file://apps/ios/Sources/Capabilities/NodeCapabilityRouter.swift#L4-L26)
- [apps/ios/Sources/Services/NodeServiceProtocols.swift](file://apps/ios/Sources/Services/NodeServiceProtocols.swift#L1-L108)

## 架构总览
应用采用“状态驱动 + 会话分离”的架构：
- NodeAppModel 作为单一真相源，持有两个 GatewayNodeSession：节点会话（node.invoke）与操作者会话（operator，用于聊天/语音/配置）。
- 视图层通过环境注入访问 NodeAppModel 与 GatewayConnectionController，实现 UI 与业务逻辑解耦。
- 网关通信以 WebSocket 为基础，RPC 方法名与参数通过 JSON 编解码，事件通过 AsyncStream 订阅。
- 生命周期与后台策略：通过 ScenePhase、BGTaskScheduler、UNUserNotificationCenter 协同实现静默推送唤醒与后台刷新。

```mermaid
graph TB
UI["视图层<br/>RootCanvas/RootTabs"] --> M["NodeAppModel<br/>状态中枢"]
M --> G1["GatewayNodeSession(node)<br/>节点会话"]
M --> G2["GatewayNodeSession(operator)<br/>操作者会话"]
M --> SRV["设备/服务协议<br/>Camera/Location/Screen/..."]
M --> HEALTH["健康监测<br/>GatewayHealthMonitor"]
M --> ROUTER["NodeCapabilityRouter<br/>命令路由"]
subgraph "连接控制"
DISC["GatewayDiscoveryModel<br/>发现"]
RES["GatewayServiceResolver<br/>服务解析"]
TLS["GatewayTLSStore/TLS 参数"]
CTRL["GatewayConnectionController<br/>连接控制器"]
end
DISC --> CTRL
RES --> CTRL
TLS --> CTRL
CTRL --> G1
CTRL --> G2
CHAT["IOSGatewayChatTransport"] --> G2
APP["OpenClawApp"] --> M
APP --> CTRL
APP --> UI
```

图表来源
- [apps/ios/Sources/OpenClawApp.swift](file://apps/ios/Sources/OpenClawApp.swift#L492-L526)
- [apps/ios/Sources/Model/NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L98-L144)
- [apps/ios/Sources/Gateway/GatewayConnectionController.swift](file://apps/ios/Sources/Gateway/GatewayConnectionController.swift#L20-L80)
- [apps/ios/Sources/Chat/IOSGatewayChatTransport.swift](file://apps/ios/Sources/Chat/IOSGatewayChatTransport.swift#L7-L20)

## 详细组件分析

### 应用启动与生命周期
- 启动阶段
  - 安装未捕获异常处理器，引导网关设置持久化与 NodeAppModel 初始化。
  - 注入 NodeAppModel 到 GatewayConnectionController，建立视图与模型的环境绑定。
  - 处理深链入与场景状态变化，更新 NodeAppModel 的 ScenePhase。
- 远程通知与后台唤醒
  - 注册远程通知，记录设备令牌并在模型可用时提交。
  - 处理静默推送：若无模型则延迟唤醒；否则尝试唤醒并返回结果；失败时调度后台刷新任务。
  - 注册 BGAppRefreshTask，周期性触发后台刷新唤醒，避免长时间挂起导致的死连接。
- 场景切换
  - 背景态：停止健康监测、开启后台连接宽限期、暂停语音唤醒与通话模式。
  - 前台态：恢复健康监测、清理重连抑制、恢复语音唤醒与通话模式、必要时强制握手重建会话。

```mermaid
sequenceDiagram
participant Sys as "系统"
participant App as "OpenClawApp"
participant Delegate as "OpenClawAppDelegate"
participant Model as "NodeAppModel"
participant Conn as "GatewayConnectionController"
Sys->>App : "应用启动"
App->>App : "安装未捕获异常处理器"
App->>Model : "初始化 NodeAppModel"
App->>Conn : "初始化 GatewayConnectionController"
App->>Sys : "注入环境(模型/控制器)"
Sys->>Delegate : "applicationDidFinishLaunching"
Delegate->>Sys : "registerForRemoteNotifications()"
Delegate->>Sys : "BGTaskScheduler.register(...)"
Sys->>Delegate : "scenePhaseChanged(.background/.active)"
Sys->>Delegate : "didReceiveRemoteNotification"
Delegate->>Model : "handleSilentPushWake(userInfo)"
Model-->>Delegate : "handled?"
Delegate->>Sys : "completionHandler(.newData/.noData)"
Sys->>Delegate : "BGAppRefreshTask"
Delegate->>Model : "handleBackgroundRefreshWake(trigger)"
Model-->>Delegate : "applied?"
Delegate->>Sys : "setTaskCompleted(success)"
```

图表来源
- [apps/ios/Sources/OpenClawApp.swift](file://apps/ios/Sources/OpenClawApp.swift#L50-L156)
- [apps/ios/Sources/OpenClawApp.swift](file://apps/ios/Sources/OpenClawApp.swift#L513-L524)

章节来源
- [apps/ios/Sources/OpenClawApp.swift](file://apps/ios/Sources/OpenClawApp.swift#L17-L156)
- [apps/ios/Sources/OpenClawApp.swift](file://apps/ios/Sources/OpenClawApp.swift#L492-L542)

### 网关连接与通信架构
- 发现与连接
  - 使用 GatewayDiscoveryModel 发现本地网关，支持调试日志与状态文本。
  - GatewayConnectionController 解析服务端点、执行 TLS 指纹探测、弹出信任提示、保存指纹并发起连接。
  - 自动重连策略：根据偏好与上次连接记录选择手动或发现式自动连接，仅对已信任网关进行自动连接。
- 会话与安全
  - 两个 GatewayNodeSession 分别承载节点命令与操作者功能，确保权限与角色分离。
  - TLS 参数要求严格：未存储指纹且未启用 TLS 的发现结果会被拒绝自动连接。
- RPC 与事件
  - IOSGatewayChatTransport 封装 chat.* RPC 与事件订阅，使用 AsyncStream 推送 tick、seqGap、health、chat、agent 等事件。
  - NodeAppModel 对外暴露 GatewayNodeSession，内部在需要时调用 refreshNodeCanvasCapability 以确保 Canvas/A2UI 可用。

```mermaid
sequenceDiagram
participant UI as "视图/控制器"
participant Conn as "GatewayConnectionController"
participant Disc as "GatewayDiscoveryModel"
participant Res as "GatewayServiceResolver"
participant TLS as "GatewayTLSStore"
participant Sess as "GatewayNodeSession"
participant Chat as "IOSGatewayChatTransport"
UI->>Conn : "connect/discover/connectManual"
Conn->>Disc : "start()/observe()"
Disc-->>Conn : "gateways/status/debugLog"
Conn->>Res : "resolveServiceEndpoint()"
Res-->>Conn : "host/port"
Conn->>TLS : "loadFingerprint()/probeTLSFingerprint()"
TLS-->>Conn : "指纹/是否需要信任"
Conn->>Sess : "applyGatewayConnectConfig(url,tls,caps,...)"
Sess-->>Conn : "连接成功/失败"
UI->>Chat : "sendMessage()/listSessions()/history()"
Chat->>Sess : "request(method,paramsJSON,timeout)"
Sess-->>Chat : "响应(JSON)"
Chat-->>UI : "解码后的结果/事件流"
```

图表来源
- [apps/ios/Sources/Gateway/GatewayConnectionController.swift](file://apps/ios/Sources/Gateway/GatewayConnectionController.swift#L90-L160)
- [apps/ios/Sources/Gateway/GatewayConnectionController.swift](file://apps/ios/Sources/Gateway/GatewayConnectionController.swift#L446-L470)
- [apps/ios/Sources/Chat/IOSGatewayChatTransport.swift](file://apps/ios/Sources/Chat/IOSGatewayChatTransport.swift#L50-L90)

章节来源
- [apps/ios/Sources/Gateway/GatewayConnectionController.swift](file://apps/ios/Sources/Gateway/GatewayConnectionController.swift#L20-L200)
- [apps/ios/Sources/Chat/IOSGatewayChatTransport.swift](file://apps/ios/Sources/Chat/IOSGatewayChatTransport.swift#L7-L143)

### 状态管理与数据流
- NodeAppModel 作为单一真相源，集中管理：
  - 网关连接状态与服务器信息、自动重连开关、配对阻塞状态。
  - 会话键、代理列表与默认代理、品牌色与会话主键。
  - 设备能力与服务：相机、屏幕录制、位置、联系人、日历、提醒、运动、手表消息。
  - 语音唤醒与通话模式：同步网关侧状态、在后台/前台切换时暂停/恢复。
  - 健康监测：定期健康检查，失败时断开并进入重连流程。
- 数据流向
  - 视图通过环境读取状态，触发 NodeAppModel 的方法更新状态。
  - 网关 RPC 与事件通过 GatewayNodeSession 与 AsyncStream 回推到 UI。
  - Canvas/A2UI 通过 ScreenController 导航与就绪探测，确保首次渲染稳定。

```mermaid
flowchart TD
Start(["进入 NodeAppModel"]) --> Init["初始化服务与会话"]
Init --> Health["启动健康监测"]
Health --> OpConn{"操作者已连接?"}
OpConn --> |是| Monitor["开始健康检查"]
OpConn --> |否| Wait["等待连接/重连"]
Monitor --> Ok{"健康?"}
Ok --> |否| Disconnect["断开并重连"]
Ok --> |是| Ready["保持连接"]
Ready --> Cmd["处理节点命令/能力路由"]
Cmd --> Resp["返回响应/错误"]
Resp --> UI["更新视图状态"]
```

图表来源
- [apps/ios/Sources/Model/NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L671-L709)
- [apps/ios/Sources/Model/NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L715-L761)

章节来源
- [apps/ios/Sources/Model/NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L47-L220)
- [apps/ios/Sources/Model/NodeAppModel+Canvas.swift](file://apps/ios/Sources/Model/NodeAppModel+Canvas.swift#L11-L102)

### 能力路由与设备服务
- NodeCapabilityRouter
  - 将 node.invoke 的命令映射到具体处理器，未知命令返回无效请求错误。
- 设备服务协议
  - 通过 NodeServiceProtocols 抽象相机、屏幕录制、位置、联系人、日历、提醒、运动、手表消息等能力，便于替换实现与测试。
- 限制与背景态策略
  - 背景态限制 canvas.*、camera.*、screen.*、talk.* 命令，避免后台滥用资源。

章节来源
- [apps/ios/Sources/Capabilities/NodeCapabilityRouter.swift](file://apps/ios/Sources/Capabilities/NodeCapabilityRouter.swift#L4-L26)
- [apps/ios/Sources/Services/NodeServiceProtocols.swift](file://apps/ios/Sources/Services/NodeServiceProtocols.swift#L1-L108)
- [apps/ios/Sources/Model/NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L763-L766)

### 视图与交互
- RootCanvas/RootTabs
  - 提供 Canvas 内容、聊天面板、设置页、快速设置与引导流程。
  - 响应场景状态变化，动态调整空闲计时器、调试状态显示与 Toast 提示。
- 深链与 A2UI
  - 支持从 Canvas 点击与深链触发的 AgentDeepLink，自动导航到 Canvas/A2UI 并探测就绪状态。

章节来源
- [apps/ios/Sources/RootCanvas.swift](file://apps/ios/Sources/RootCanvas.swift#L4-L275)
- [apps/ios/Sources/RootTabs.swift](file://apps/ios/Sources/RootTabs.swift#L1-L91)
- [apps/ios/Sources/Model/NodeAppModel+Canvas.swift](file://apps/ios/Sources/Model/NodeAppModel+Canvas.swift#L26-L70)

## 依赖分析
- 目标与依赖
  - OpenClaw 主应用依赖 OpenClawKit、OpenClawChatUI、OpenClawProtocol、SwabbleKit，并嵌入分享扩展、小组件与 WatchApp。
  - 测试目标依赖 SwabbleKit 与 OpenClawKit。
- 配置与构建
  - 通过 project.yml 统一管理 Bundle ID、签名、Info.plist 字段、后台模式、Bonjour 服务、权限描述等。
  - 预构建脚本集成 SwiftFormat 与 SwiftLint，保证代码风格一致。

```mermaid
graph LR
O["OpenClaw(应用)"] --> P1["OpenClawKit"]
O --> P2["OpenClawChatUI"]
O --> P3["OpenClawProtocol"]
O --> P4["SwabbleKit"]
O --> E1["OpenClawShareExtension"]
O --> E2["OpenClawActivityWidget"]
O --> W["OpenClawWatchApp"]
W --> WE["OpenClawWatchExtension"]
```

图表来源
- [apps/ios/project.yml](file://apps/ios/project.yml#L38-L60)
- [apps/ios/project.yml](file://apps/ios/project.yml#L14-L18)

章节来源
- [apps/ios/project.yml](file://apps/ios/project.yml#L1-L324)

## 性能考虑
- 后台连接与重连
  - 使用后台宽限期与租约机制抑制频繁重连，避免后台 socket 死连接。
  - 前台恢复时优先健康检查，必要时强制握手重建会话。
- 资源占用
  - 背景态暂停语音唤醒与通话模式，释放麦克风与 CPU。
  - Canvas/A2UI 就绪探测与 TCP 预检，减少首帧失败与重试成本。
- 网络与安全
  - 严格 TLS 要求与指纹存储，避免明文连接与中间人风险。
  - 健康检查与异常降级，降低长尾失败影响。

[本节为通用指导，无需列出章节来源]

## 故障排查指南
- 构建与签名基线
  - 重新生成工程、确认团队与 Bundle ID、检查 Provisioning Profile。
- 网关状态与配对
  - 在“设置 -> 网关”查看状态、服务器与远端地址；若提示配对/认证阻塞，需在 Telegram 上完成批准后重连。
- 发现与诊断
  - 开启“发现调试日志”，在“设置 -> 网关 -> 发现日志”查看细节。
  - 若网络路径不明确，切换到手动主机/端口与 TLS，保存为上次连接。
- 日志过滤
  - Xcode 控制台按子系统/类别过滤：ai.openclaw.ios、GatewayDiag、APNs registration failed。
- 背景行为验证
  - 先在前台复现，再测试后台切回与重连行为。

章节来源
- [apps/ios/README.md](file://apps/ios/README.md#L120-L142)

## 结论
该 iOS 应用以 NodeAppModel 为核心状态中枢，结合 GatewayConnectionController 与会话分离策略，实现了稳定可靠的网关连接与丰富的设备能力集成。通过严格的后台策略、健康监测与错误降级，兼顾用户体验与系统资源约束。配合清晰的模块边界与协议抽象，为后续扩展与维护提供了良好基础。

[本节为总结性内容，无需列出章节来源]

## 附录
- 开发与部署
  - 使用 XcodeGen 生成工程，遵循 README 中的手动部署流程与签名配置。
- APNs 期望
  - 应用启动即注册远程通知；Entitlements 中设置 aps-environment；调试构建注册沙盒，发布构建注册生产。
- 已知限制
  - 严格后台命令限制、位置权限要求 Always、语音唤醒与通话模式互斥、APNs 受本地签名与主题一致性影响。

章节来源
- [apps/ios/README.md](file://apps/ios/README.md#L53-L109)
- [apps/ios/project.yml](file://apps/ios/project.yml#L101-L144)