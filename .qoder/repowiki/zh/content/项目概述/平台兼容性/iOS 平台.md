# iOS 平台

<cite>
**本文引用的文件**
- [apps/ios/README.md](file://apps/ios/README.md)
- [docs/platforms/ios.md](file://docs/platforms/ios.md)
- [apps/ios/project.yml](file://apps/ios/project.yml)
- [apps/ios/Sources/OpenClaw.entitlements](file://apps/ios/Sources/OpenClaw.entitlements)
- [apps/ios/Sources/Gateway/GatewayConnectionController.swift](file://apps/ios/Sources/Gateway/GatewayConnectionController.swift)
- [apps/ios/Sources/Capabilities/NodeCapabilityRouter.swift](file://apps/ios/Sources/Capabilities/NodeCapabilityRouter.swift)
- [apps/ios/Sources/Device/NetworkStatusService.swift](file://apps/ios/Sources/Device/NetworkStatusService.swift)
- [apps/ios/Sources/Chat/IOSGatewayChatTransport.swift](file://apps/ios/Sources/Chat/IOSGatewayChatTransport.swift)
- [apps/shared/OpenClawKit/Package.swift](file://apps/shared/OpenClawKit/Package.swift)
- [apps/ios/Config/Signing.xcconfig](file://apps/ios/Config/Signing.xcconfig)
</cite>

## 目录
1. [简介](#简介)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖关系分析](#依赖关系分析)
7. [性能与功耗考量](#性能与功耗考量)
8. [故障排查指南](#故障排查指南)
9. [结论](#结论)
10. [附录](#附录)

## 简介
本章节面向 iOS 平台的兼容性与使用说明，覆盖系统版本支持、设备兼容性、安装与配置流程、后台运行限制与权限配置、沙箱与推送通知、后台任务处理、性能优化与电池续航策略，以及与 macOS 主应用（网关）之间的数据同步与通信方式。内容基于仓库中 iOS 应用源码与文档整理而成，确保技术细节可追溯至具体文件。

## 项目结构
iOS 应用位于 apps/ios 目录，采用 Swift 语言与 Xcode 工程管理；共享协议与能力封装在 apps/shared/OpenClawKit 中，供多端复用。工程通过 xcodegen 生成，目标平台为 iOS 18+，并包含分享扩展、小组件与 watchOS 扩展等周边组件。

```mermaid
graph TB
subgraph "iOS 应用"
A["OpenClaw 应用<br/>iOS 18+"] --> B["网关连接控制器<br/>GatewayConnectionController"]
A --> C["能力路由<br/>NodeCapabilityRouter"]
A --> D["网络状态服务<br/>NetworkStatusService"]
A --> E["聊天传输层<br/>IOSGatewayChatTransport"]
A --> F["推送权限配置<br/>OpenClaw.entitlements"]
A --> G["签名配置<br/>Signing.xcconfig"]
end
subgraph "共享库"
H["OpenClawKit<br/>iOS 18+, macOS 15+"]
I["OpenClawProtocol"]
J["OpenClawChatUI"]
end
B --> H
C --> H
D --> H
E --> H
H --> I
H --> J
```

图表来源
- [apps/ios/project.yml](file://apps/ios/project.yml#L1-L324)
- [apps/shared/OpenClawKit/Package.swift](file://apps/shared/OpenClawKit/Package.swift#L1-L62)

章节来源
- [apps/ios/project.yml](file://apps/ios/project.yml#L1-L324)
- [apps/shared/OpenClawKit/Package.swift](file://apps/shared/OpenClawKit/Package.swift#L1-L62)

## 核心组件
- 网关连接控制器：负责发现、解析、信任验证与自动重连，支持 Bonjour、手动主机端口与 TLS 指纹校验。
- 能力路由：将节点命令分发到对应处理器，统一错误处理。
- 网络状态服务：基于 Network.framework 提供路径状态、接口类型与费用/受限标记。
- 聊天传输层：通过网关会话发起 RPC 请求与事件订阅，承载聊天与健康检查。
- 推送权限：通过 entitlements 配置 aps-environment，结合网关侧注册流程完成 APNs 集成。
- 签名配置：集中管理 Bundle ID、开发团队与自动签名策略，便于本地与 CI 使用。

章节来源
- [apps/ios/Sources/Gateway/GatewayConnectionController.swift](file://apps/ios/Sources/Gateway/GatewayConnectionController.swift#L1-L800)
- [apps/ios/Sources/Capabilities/NodeCapabilityRouter.swift](file://apps/ios/Sources/Capabilities/NodeCapabilityRouter.swift#L1-L26)
- [apps/ios/Sources/Device/NetworkStatusService.swift](file://apps/ios/Sources/Device/NetworkStatusService.swift#L1-L70)
- [apps/ios/Sources/Chat/IOSGatewayChatTransport.swift](file://apps/ios/Sources/Chat/IOSGatewayChatTransport.swift#L1-L143)
- [apps/ios/Sources/OpenClaw.entitlements](file://apps/ios/Sources/OpenClaw.entitlements#L1-L10)
- [apps/ios/Config/Signing.xcconfig](file://apps/ios/Config/Signing.xcconfig#L1-L20)

## 架构总览
iOS 节点应用以“网关连接控制器”为核心，围绕其完成服务发现、信任校验、自动重连与能力注册；通过“聊天传输层”与网关进行双向 RPC 通信；“能力路由”负责节点命令的分发执行；“网络状态服务”提供实时网络条件；“推送权限配置”保障消息到达。

```mermaid
sequenceDiagram
participant U as "用户"
participant APP as "iOS 应用"
participant DISC as "网关发现模型"
participant CONN as "网关连接控制器"
participant GW as "网关(Gateway)"
U->>APP : 启动应用
APP->>DISC : 启动发现(Bonjour/手动)
DISC-->>CONN : 发现结果/状态文本/调试日志
CONN->>CONN : 解析服务端点/校验TLS指纹
CONN->>GW : 建立WebSocket连接(带能力/权限)
GW-->>CONN : 认证/配对/会话建立
CONN-->>APP : 连接状态更新
APP->>GW : 节点命令调用(canvas/camera/screen/...)
GW-->>APP : 返回结果/事件流
```

图表来源
- [apps/ios/Sources/Gateway/GatewayConnectionController.swift](file://apps/ios/Sources/Gateway/GatewayConnectionController.swift#L90-L160)
- [apps/ios/Sources/Chat/IOSGatewayChatTransport.swift](file://apps/ios/Sources/Chat/IOSGatewayChatTransport.swift#L15-L96)

## 详细组件分析

### 系统版本与设备兼容性
- 最低系统版本：iOS 18.0（工程配置与部署目标一致）。
- 目标设备：iPhone（单场景支持），iPad 支持横竖屏方向。
- 多端共享库：OpenClawKit 明确声明 iOS 18+ 与 macOS 15+，保证协议与 UI 组件跨平台一致性。

章节来源
- [apps/ios/project.yml](file://apps/ios/project.yml#L4-L6)
- [apps/ios/project.yml](file://apps/ios/project.yml#L134-L143)
- [apps/shared/OpenClawKit/Package.swift](file://apps/shared/OpenClawKit/Package.swift#L7-L10)

### 安装与配置流程
- 分发状态：当前为内部预览，主要通过本地/手动从源码部署（Xcode）。
- 必备工具：Xcode 16+、pnpm、xcodegen、Apple 开发签名。
- 关键步骤：安装依赖、配置签名、生成工程、打开并运行；如个人团队签名失败，可通过本地签名配置覆盖 Bundle ID。
- 网关配对与连接：先启动网关，iOS 设置中选择已发现网关或手动输入主机端口，批准配对请求后验证连接状态。

章节来源
- [apps/ios/README.md](file://apps/ios/README.md#L1-L142)
- [docs/platforms/ios.md](file://docs/platforms/ios.md#L28-L50)

### 后台运行限制与权限配置
- 后台模式：启用 audio 与 remote-notification 背景模式，支持后台远程通知触发。
- 权限清单：相机、麦克风、位置（使用时/始终）、运动、相册、Bonjour 服务、本地网络访问等。
- 语音唤醒与通话：两者共用麦克风，通话期间抑制唤醒捕获；后台音频可能被系统挂起，建议前台执行摄像头/屏幕/通话类命令。
- 位置自动化：需“始终”授权；测试路径包含后台触发移动/地理围栏、验证事件送达与资源影响。

章节来源
- [apps/ios/project.yml](file://apps/ios/project.yml#L115-L131)
- [apps/ios/README.md](file://apps/ios/README.md#L70-L100)
- [apps/ios/README.md](file://apps/ios/README.md#L101-L110)

### 沙箱限制与推送通知
- 沙箱：应用受 iOS 沙箱约束，网络访问需遵循 ATS 与本地网络权限；Bonjour 服务通过 NSBonjourServices 声明。
- 推送通知：应用启动时调用注册远程通知；entitlements 中设置 aps-environment；实际注册发生在与网关建立连接后；本地/发布构建分别走沙箱/生产环境。
- 调试要点：若推送能力或配置文件不匹配，运行时会记录“APNs 注册失败”；可通过 Xcode 日志过滤子系统信号定位问题。

章节来源
- [apps/ios/project.yml](file://apps/ios/project.yml#L120-L122)
- [apps/ios/project.yml](file://apps/ios/project.yml#L123-L124)
- [apps/ios/Sources/OpenClaw.entitlements](file://apps/ios/Sources/OpenClaw.entitlements#L1-L10)
- [apps/ios/README.md](file://apps/ios/README.md#L53-L61)
- [apps/ios/README.md](file://apps/ios/README.md#L120-L142)

### 后台任务处理机制
- 场景切换：根据 ScenePhase 在后台停止发现，在活跃/非活跃时恢复发现并尝试自动重连。
- 自动重连：在满足条件（自动连接开关、上次连接信息、信任指纹存在）下，优先连接已信任网关；失败后避免重复连接循环。
- 服务解析：Bonjour 解析在主线程运行，确保回调安全；超时保护防止 UI 卡死。

```mermaid
flowchart TD
Start(["进入场景"]) --> CheckPhase{"ScenePhase"}
CheckPhase --> |Background| StopDisc["停止发现"]
CheckPhase --> |Active/Inactive| StartDisc["启动发现并尝试自动重连"]
StartDisc --> HasSaved["存在上次连接/信任指纹?"]
HasSaved --> |是| AutoConn["自动连接已信任网关"]
HasSaved --> |否| Idle["保持空闲"]
AutoConn --> Done(["完成"])
StopDisc --> Done
Idle --> Done
```

图表来源
- [apps/ios/Sources/Gateway/GatewayConnectionController.swift](file://apps/ios/Sources/Gateway/GatewayConnectionController.swift#L64-L75)
- [apps/ios/Sources/Gateway/GatewayConnectionController.swift](file://apps/ios/Sources/Gateway/GatewayConnectionController.swift#L308-L429)

章节来源
- [apps/ios/Sources/Gateway/GatewayConnectionController.swift](file://apps/ios/Sources/Gateway/GatewayConnectionController.swift#L64-L75)
- [apps/ios/Sources/Gateway/GatewayConnectionController.swift](file://apps/ios/Sources/Gateway/GatewayConnectionController.swift#L421-L429)

### 节点命令与能力路由
- 能力路由：根据命令名分发到对应处理器，未识别命令返回未知命令错误；处理器统一返回桥接响应。
- 节点命令：支持 canvas、screen、camera、location、talk 等能力；后台执行受限，前台体验更稳定。

章节来源
- [apps/ios/Sources/Capabilities/NodeCapabilityRouter.swift](file://apps/ios/Sources/Capabilities/NodeCapabilityRouter.swift#L1-L26)
- [apps/ios/Sources/Gateway/GatewayConnectionController.swift](file://apps/ios/Sources/Gateway/GatewayConnectionController.swift#L787-L800)

### 网络状态与连接策略
- 网络监控：使用 Network.framework 的 NWPathMonitor 获取路径状态、是否昂贵/受限及接口类型（WiFi/蜂窝/以太网等）。
- 超时与回退：设定超时时间，若无路径更新则返回默认状态，避免阻塞。
- 连接策略：优先信任指纹的已知网关；Bonjour 解析失败时可切换手动主机端口；TLS 强制策略依据主机名判定。

章节来源
- [apps/ios/Sources/Device/NetworkStatusService.swift](file://apps/ios/Sources/Device/NetworkStatusService.swift#L1-L70)
- [apps/ios/Sources/Gateway/GatewayConnectionController.swift](file://apps/ios/Sources/Gateway/GatewayConnectionController.swift#L516-L523)
- [apps/ios/Sources/Gateway/GatewayConnectionController.swift](file://apps/ios/Sources/Gateway/GatewayConnectionController.swift#L659-L667)
- [apps/ios/Sources/Gateway/GatewayConnectionController.swift](file://apps/ios/Sources/Gateway/GatewayConnectionController.swift#L673-L703)

### 与 macOS 主应用（网关）的数据同步与通信
- 通信协议：通过 WebSocket 连接网关，RPC 方法用于聊天发送、历史查询、会话列表、健康检查与事件订阅。
- 事件流：订阅服务器事件，接收心跳、序列号缺失、健康状态、聊天与代理事件等。
- 会话集成：聊天传输层直接对接网关会话，无需节点风格订阅；事件驱动式更新。

```mermaid
sequenceDiagram
participant APP as "iOS 应用"
participant CHAT as "聊天传输层"
participant GW as "网关(Gateway)"
APP->>CHAT : 发送消息/请求历史/列出会话
CHAT->>GW : RPC 调用(chat.send/sessions.list/chat.history/health)
GW-->>CHAT : 返回响应(JSON)
CHAT-->>APP : 解码并派发事件(tick/health/chat/agent)
```

图表来源
- [apps/ios/Sources/Chat/IOSGatewayChatTransport.swift](file://apps/ios/Sources/Chat/IOSGatewayChatTransport.swift#L15-L96)
- [apps/ios/Sources/Chat/IOSGatewayChatTransport.swift](file://apps/ios/Sources/Chat/IOSGatewayChatTransport.swift#L98-L141)

章节来源
- [apps/ios/Sources/Chat/IOSGatewayChatTransport.swift](file://apps/ios/Sources/Chat/IOSGatewayChatTransport.swift#L1-L143)

## 依赖关系分析
- 工程配置：Xcode 工程通过 xcodegen 生成，目标 iOS 18+，包含主应用、分享扩展、小组件与 watchOS 应用/扩展。
- 共享库：OpenClawKit 提供协议与聊天 UI，明确最低系统版本；测试目标启用严格并发与实验特性。
- 签名配置：集中定义 Bundle ID 与开发团队，支持本地覆盖，便于贡献者与 CI 使用。

```mermaid
graph LR
P["project.yml"] --> O["OpenClaw 应用"]
P --> S["分享扩展"]
P --> W["小组件"]
P --> WK["watchOS 应用/扩展"]
O --> K["OpenClawKit"]
K --> PR["OpenClawProtocol"]
K --> CU["OpenClawChatUI"]
CFG["Signing.xcconfig"] --> O
```

图表来源
- [apps/ios/project.yml](file://apps/ios/project.yml#L1-L324)
- [apps/shared/OpenClawKit/Package.swift](file://apps/shared/OpenClawKit/Package.swift#L1-L62)
- [apps/ios/Config/Signing.xcconfig](file://apps/ios/Config/Signing.xcconfig#L1-L20)

章节来源
- [apps/ios/project.yml](file://apps/ios/project.yml#L1-L324)
- [apps/shared/OpenClawKit/Package.swift](file://apps/shared/OpenClawKit/Package.swift#L1-L62)
- [apps/ios/Config/Signing.xcconfig](file://apps/ios/Config/Signing.xcconfig#L1-L20)

## 性能与功耗考量
- 语音功能：后台音频可能被系统挂起，建议前台执行；通话期间抑制唤醒捕获，避免资源冲突。
- 位置自动化：仅用于移动/到达/离开等信号，不建议持续 GPS 轮询以维持唤醒；测试包含资源影响评估。
- 网络策略：根据 NetworkStatusService 判断网络状态与费用/受限标记，合理安排任务执行时机。
- 自动重连：避免在认证/配对异常时频繁重试，减少不必要的网络开销与设备发热。

章节来源
- [apps/ios/README.md](file://apps/ios/README.md#L70-L100)
- [apps/ios/Sources/Device/NetworkStatusService.swift](file://apps/ios/Sources/Device/NetworkStatusService.swift#L1-L70)
- [apps/ios/Sources/Gateway/GatewayConnectionController.swift](file://apps/ios/Sources/Gateway/GatewayConnectionController.swift#L421-L429)

## 故障排查指南
- 构建与签名基线：重新生成工程、确认团队与 Bundle ID、检查自动签名配置。
- 网关状态核验：在设置中查看状态文本、服务器与远端地址，确认是否处于配对/认证限制。
- 配对流程：若未出现提示，通过命令行批准后再重连。
- 发现问题定位：开启发现调试日志，查看“发现日志”；必要时切换手动主机端口+TLS。
- 日志过滤：在 Xcode 控制台按子系统/类别筛选，如“ai.openclaw.ios”、“GatewayDiag”、“APNs 注册失败”。
- 背景行为验证：先在前台复现，再验证后台切换后的重连与恢复。

章节来源
- [apps/ios/README.md](file://apps/ios/README.md#L120-L142)
- [docs/platforms/ios.md](file://docs/platforms/ios.md#L97-L103)

## 结论
iOS 节点应用在工程层面具备清晰的目标平台与模块划分，通过严格的权限与背景模式配置、完善的网关连接与自动重连机制、以及基于 Network.framework 的网络状态感知，为后续在前台与后台场景下的稳定运行奠定基础。配合共享库与 macOS 网关的 RPC 通信，形成统一的能力开放与数据同步通道。随着开发迭代，建议持续完善后台稳定性与权限边界，确保用户体验与系统资源的平衡。

## 附录
- 快速开始：启动网关、在 iOS 设置中选择网关、批准配对请求、验证连接状态。
- Canvas/A2UI：通过节点命令导航到 Canvas 或 A2UI，支持 eval 与截图。
- 常见错误：节点后台不可用、A2UI 主机未配置、配对提示未出现、重装后重连失败等。

章节来源
- [docs/platforms/ios.md](file://docs/platforms/ios.md#L28-L109)