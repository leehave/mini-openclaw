# iOS 平台支持

<cite>
**本文引用的文件**
- [apps/ios/README.md](file://apps/ios/README.md)
- [apps/ios/project.yml](file://apps/ios/project.yml)
- [apps/ios/Signing.xcconfig](file://apps/ios/Signing.xcconfig)
- [apps/ios/LocalSigning.xcconfig.example](file://apps/ios/LocalSigning.xcconfig.example)
- [apps/ios/fastlane/Fastfile](file://apps/ios/fastlane/Fastfile)
- [apps/ios/Sources/Gateway/GatewayConnectionController.swift](file://apps/ios/Sources/Gateway/GatewayConnectionController.swift)
- [apps/ios/Sources/Capabilities/NodeCapabilityRouter.swift](file://apps/ios/Sources/Capabilities/NodeCapabilityRouter.swift)
- [apps/ios/Sources/Voice/VoiceWakeManager.swift](file://apps/ios/Sources/Voice/VoiceWakeManager.swift)
- [apps/ios/Sources/Camera/CameraController.swift](file://apps/ios/Sources/Camera/CameraController.swift)
- [apps/ios/Sources/Screen/ScreenController.swift](file://apps/ios/Sources/Screen/ScreenController.swift)
- [apps/ios/Sources/Location/LocationService.swift](file://apps/ios/Sources/Location/LocationService.swift)
- [apps/ios/Sources/Model/NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift)
- [apps/ios/Sources/Services/NodeServiceProtocols.swift](file://apps/ios/Sources/Services/NodeServiceProtocols.swift)
- [apps/ios/Sources/Settings/SettingsTab.swift](file://apps/ios/Sources/Settings/SettingsTab.swift)
</cite>

## 目录
1. [简介](#简介)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖关系分析](#依赖关系分析)
7. [性能考虑](#性能考虑)
8. [故障排查指南](#故障排查指南)
9. [结论](#结论)
10. [附录](#附录)

## 简介
本文件面向 OpenClaw 的 iOS 平台支持，系统性阐述 iOS 节点应用的架构与功能特性，覆盖设备配对、Canvas 表面、语音触发转发、相机控制、位置自动化、后台行为与权限约束等主题。文档同时说明 iOS 与网关的连接机制（Bonjour 发现、TLS 指纹信任、WebSocket 连接）、iOS 权限模型与安全限制下的实现策略，并提供开发与部署指南（签名配置、Fastlane 流水线、测试流程）。

## 项目结构
iOS 应用位于 apps/ios 目录，采用 Swift/SwiftUI 实现，核心模块包括：
- 网关连接与发现：GatewayConnectionController、GatewayDiscoveryModel、GatewaySettingsStore、GatewayTLSStore
- 能力路由与节点命令：NodeCapabilityRouter、NodeAppModel
- 媒体与输入：CameraController、ScreenController、VoiceWakeManager
- 服务接口协议：NodeServiceProtocols
- 设置与 UI：SettingsTab、RootCanvas、RootTabs、RootView
- 扩展与小组件：ShareExtension、ActivityWidget、WatchApp/WatchExtension
- 配置与构建：project.yml、Signing.xcconfig、LocalSigning.xcconfig.example、fastlane/Fastfile

```mermaid
graph TB
subgraph "iOS 应用"
A["NodeAppModel<br/>会话与状态管理"]
B["GatewayConnectionController<br/>发现/连接/信任提示"]
C["NodeCapabilityRouter<br/>命令路由"]
D["ScreenController<br/>Canvas/Web 视图"]
E["CameraController<br/>拍照/录视频"]
F["VoiceWakeManager<br/>语音唤醒"]
G["LocationService<br/>位置授权/更新"]
H["SettingsTab<br/>设置与调试"]
end
subgraph "扩展与小组件"
X["ShareExtension"]
Y["ActivityWidget"]
Z["WatchApp/WatchExtension"]
end
subgraph "配置与构建"
P["project.yml"]
S["Signing.xcconfig"]
L["LocalSigning.xcconfig.example"]
FTL["fastlane/Fastfile"]
end
A --> B
A --> C
A --> D
A --> E
A --> F
A --> G
A --> H
H --> B
H --> A
P --> S
P --> L
P --> FTL
```

图表来源
- [apps/ios/Sources/Model/NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L47-L120)
- [apps/ios/Sources/Gateway/GatewayConnectionController.swift](file://apps/ios/Sources/Gateway/GatewayConnectionController.swift#L20-L80)
- [apps/ios/Sources/Capabilities/NodeCapabilityRouter.swift](file://apps/ios/Sources/Capabilities/NodeCapabilityRouter.swift#L4-L26)
- [apps/ios/Sources/Screen/ScreenController.swift](file://apps/ios/Sources/Screen/ScreenController.swift#L6-L26)
- [apps/ios/Sources/Camera/CameraController.swift](file://apps/ios/Sources/Camera/CameraController.swift#L6-L12)
- [apps/ios/Sources/Voice/VoiceWakeManager.swift](file://apps/ios/Sources/Voice/VoiceWakeManager.swift#L82-L120)
- [apps/ios/Sources/Location/LocationService.swift](file://apps/ios/Sources/Location/LocationService.swift#L5-L22)
- [apps/ios/Sources/Settings/SettingsTab.swift](file://apps/ios/Sources/Settings/SettingsTab.swift#L9-L61)
- [apps/ios/project.yml](file://apps/ios/project.yml#L1-L324)
- [apps/ios/Signing.xcconfig](file://apps/ios/Signing.xcconfig#L1-L21)
- [apps/ios/LocalSigning.xcconfig.example](file://apps/ios/LocalSigning.xcconfig.example#L1-L16)
- [apps/ios/fastlane/Fastfile](file://apps/ios/fastlane/Fastfile#L87-L167)

章节来源
- [apps/ios/project.yml](file://apps/ios/project.yml#L1-L324)
- [apps/ios/README.md](file://apps/ios/README.md#L1-L142)

## 核心组件
- NodeAppModel：应用主状态机，负责节点与操作员双连接、健康监测、会话键管理、通知与深链处理、Talk/VoiceWake 协调、后台保活与重连策略。
- GatewayConnectionController：负责 Bonjour 发现、服务端点解析、TLS 指纹探测与信任提示、自动/手动连接、自动重连与场景切换恢复。
- NodeCapabilityRouter：将来自 Canvas 的命令请求分派到具体能力处理器（如 camera.*、screen.*、canvas.*）。
- ScreenController：承载 Canvas Web 内容，支持导航、快照、A2UI 动作回调、调试状态注入。
- CameraController：封装相机拍照/录视频，含权限检查、设备选择、质量/时长裁剪、转码与错误映射。
- VoiceWakeManager：基于 SFSpeech 的唤醒词检测，麦克风生命周期管理，与 Talk 模式互斥协调。
- LocationService：位置授权、一次性定位、显著位置变化监听、超时与年龄策略。
- SettingsTab：集中配置入口，涵盖网关配对/连接、功能开关、调试日志、设备信息等。
- NodeServiceProtocols：定义各能力服务的协议接口，便于替换与测试。

章节来源
- [apps/ios/Sources/Model/NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L47-L120)
- [apps/ios/Sources/Gateway/GatewayConnectionController.swift](file://apps/ios/Sources/Gateway/GatewayConnectionController.swift#L20-L80)
- [apps/ios/Sources/Capabilities/NodeCapabilityRouter.swift](file://apps/ios/Sources/Capabilities/NodeCapabilityRouter.swift#L4-L26)
- [apps/ios/Sources/Screen/ScreenController.swift](file://apps/ios/Sources/Screen/ScreenController.swift#L6-L26)
- [apps/ios/Sources/Camera/CameraController.swift](file://apps/ios/Sources/Camera/CameraController.swift#L6-L12)
- [apps/ios/Sources/Voice/VoiceWakeManager.swift](file://apps/ios/Sources/Voice/VoiceWakeManager.swift#L82-L120)
- [apps/ios/Sources/Location/LocationService.swift](file://apps/ios/Sources/Location/LocationService.swift#L5-L22)
- [apps/ios/Sources/Settings/SettingsTab.swift](file://apps/ios/Sources/Settings/SettingsTab.swift#L9-L61)
- [apps/ios/Sources/Services/NodeServiceProtocols.swift](file://apps/ios/Sources/Services/NodeServiceProtocols.swift#L1-L108)

## 架构总览
iOS 节点应用通过 NodeAppModel 统一调度，使用 GatewayConnectionController 完成与网关的握手与会话建立；Canvas 由 ScreenController 承载并通过 NodeCapabilityRouter 将命令下发至具体能力模块；VoiceWakeManager 与 TalkModeManager 协同实现语音交互；LocationService 提供位置能力；SettingsTab 提供配置与诊断。

```mermaid
sequenceDiagram
participant U as "用户"
participant UI as "SettingsTab"
participant NAM as "NodeAppModel"
participant GC as "GatewayConnectionController"
participant GW as "OpenClaw 网关"
U->>UI : "输入配对码/点击连接"
UI->>GC : "applySetupCodeAndConnect()"
GC->>GC : "resolveServiceEndpoint()/probeTLSFingerprint()"
GC-->>UI : "trust prompt 或直接连接"
UI->>NAM : "applyGatewayConnectConfig(cfg)"
NAM->>GW : "WebSocket 握手/注册 node 角色"
GW-->>NAM : "连接成功/健康检查"
NAM-->>UI : "状态更新/可用功能列表"
```

图表来源
- [apps/ios/Sources/Settings/SettingsTab.swift](file://apps/ios/Sources/Settings/SettingsTab.swift#L714-L733)
- [apps/ios/Sources/Gateway/GatewayConnectionController.swift](file://apps/ios/Sources/Gateway/GatewayConnectionController.swift#L91-L156)
- [apps/ios/Sources/Model/NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L671-L709)

## 详细组件分析

### 网关连接与发现（Bonjour/TLS/WS）
- 发现与解析：通过 Bonjour SRV/A/AAAA 解析服务端点，必要时回退到 TXT 记录；支持自定义端口与强制 TLS（例如 .ts.net 域名）。
- TLS 指纹信任：首次连接探测远端证书指纹，弹出信任提示；信任后持久化指纹，后续自动连接仅允许已信任的证书。
- 自动/手动连接：支持自动连接（上次已信任网关）、首选稳定 ID、最后发现 ID；也支持手动主机/端口/TLS。
- 场景与后台：前台启动发现，后台停止；场景回到前台时尝试自动重连并进行健康检查；后台有保活租约与抑制策略以避免频繁重连。

```mermaid
flowchart TD
Start(["开始"]) --> LoadCfg["加载本地配置/实例ID"]
LoadCfg --> Resolve["解析服务端点(SRV/A/AAAA)"]
Resolve --> TLSReq{"需要 TLS？"}
TLSReq --> |是| Probe["探测 TLS 指纹"]
TLSReq --> |否| BuildURL["构建 wss/ws URL"]
Probe --> Trust{"已信任指纹？"}
Trust --> |否| Prompt["弹出信任提示"]
Trust --> |是| SaveTrust["保存指纹"]
Prompt --> Accept{"用户接受？"}
Accept --> |是| SaveTrust
Accept --> |否| Decline["取消连接"]
SaveTrust --> BuildURL
BuildURL --> Connect["发起连接/注册 node 角色"]
Connect --> Health["健康检查/自动重连"]
Health --> End(["结束"])
```

图表来源
- [apps/ios/Sources/Gateway/GatewayConnectionController.swift](file://apps/ios/Sources/Gateway/GatewayConnectionController.swift#L91-L278)
- [apps/ios/Sources/Model/NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L671-L709)

章节来源
- [apps/ios/Sources/Gateway/GatewayConnectionController.swift](file://apps/ios/Sources/Gateway/GatewayConnectionController.swift#L20-L479)
- [apps/ios/Sources/Model/NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L300-L375)

### Canvas 表面与 A2UI 动作
- 导航与加载：支持本地 Canvas scaffold 与外部 URL；禁止从远程网关加载环回地址；可按需启用调试状态。
- 快照与评估：提供 PNG/JPEG 快照与 JavaScript 评估，用于 A2UI 交互与调试。
- A2UI 动作：捕获按钮点击等动作，构造消息上下文并发送至网关代理，返回状态反馈给前端。

```mermaid
sequenceDiagram
participant SC as "ScreenController"
participant JS as "WebView"
participant NAM as "NodeAppModel"
participant GW as "网关"
SC->>JS : "load()/reload()"
JS-->>SC : "页面就绪"
SC->>SC : "waitForA2UIReady()"
SC->>NAM : "handleCanvasA2UIAction(body)"
NAM->>GW : "sendAgentRequest(link)"
GW-->>NAM : "响应/错误"
NAM-->>SC : "jsDispatchA2UIActionStatus(...)"
SC-->>JS : "执行 JS 更新 UI"
```

图表来源
- [apps/ios/Sources/Screen/ScreenController.swift](file://apps/ios/Sources/Screen/ScreenController.swift#L97-L127)
- [apps/ios/Sources/Model/NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L222-L297)

章节来源
- [apps/ios/Sources/Screen/ScreenController.swift](file://apps/ios/Sources/Screen/ScreenController.swift#L6-L268)
- [apps/ios/Sources/Model/NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L222-L297)

### 语音触发转发（Voice Wake）
- 权限与会话：请求麦克风与语音识别权限；配置音频会话参数；在模拟器上禁用以规避音频栈问题。
- 唤醒词匹配：实时采集音频流，经识别结果与唤醒词门控匹配，提取命令并回调。
- 与 Talk 协调：Talk 模式开启时暂停 Voice Wake，避免麦克风抢占；Talk 结束后恢复 Voice Wake。

```mermaid
flowchart TD
Init["初始化 VoiceWakeManager"] --> Perm["请求麦克风/语音权限"]
Perm --> Ready{"权限就绪？"}
Ready --> |否| Denied["显示权限提示/停止"]
Ready --> |是| Start["配置音频会话/安装 Tap"]
Start --> Listen["开始识别/持续监听"]
Listen --> Match{"匹配唤醒词？"}
Match --> |是| Dispatch["回调上层命令"]
Match --> |否| Listen
Dispatch --> Restart["稍后重启监听"]
```

图表来源
- [apps/ios/Sources/Voice/VoiceWakeManager.swift](file://apps/ios/Sources/Voice/VoiceWakeManager.swift#L160-L213)
- [apps/ios/Sources/Voice/VoiceWakeManager.swift](file://apps/ios/Sources/Voice/VoiceWakeManager.swift#L301-L350)

章节来源
- [apps/ios/Sources/Voice/VoiceWakeManager.swift](file://apps/ios/Sources/Voice/VoiceWakeManager.swift#L82-L120)
- [apps/ios/Sources/Voice/VoiceWakeManager.swift](file://apps/ios/Sources/Voice/VoiceWakeManager.swift#L160-L213)
- [apps/ios/Sources/Voice/VoiceWakeManager.swift](file://apps/ios/Sources/Voice/VoiceWakeManager.swift#L301-L350)

### 相机控制（拍照/录视频）
- 权限与设备：前置/后置摄像头选择、设备列表枚举；默认最大宽度与质量裁剪，避免过大负载。
- 拍照：预热会话、延时拍摄、JPEG 转码与尺寸返回。
- 录像：可选音频，MOV -> MP4 转码，返回数据与时长/音频标记。
- 错误映射：统一错误类型，便于上层展示与日志记录。

```mermaid
flowchart TD
Req["接收参数(facing/format/maxWidth/quality/delayMs)"] --> Auth["检查相机/麦克风权限"]
Auth --> Session["准备会话/选择设备"]
Session --> Warm["预热/延时"]
Warm --> Shot{"拍照还是录视频？"}
Shot --> |拍照| Snap["捕获照片并转码"]
Shot --> |录视频| Clip["录制 MOV 后转 MP4"]
Snap --> Done["返回格式/尺寸/base64"]
Clip --> Done
```

图表来源
- [apps/ios/Sources/Camera/CameraController.swift](file://apps/ios/Sources/Camera/CameraController.swift#L40-L88)
- [apps/ios/Sources/Camera/CameraController.swift](file://apps/ios/Sources/Camera/CameraController.swift#L90-L142)
- [apps/ios/Sources/Camera/CameraController.swift](file://apps/ios/Sources/Camera/CameraController.swift#L217-L252)

章节来源
- [apps/ios/Sources/Camera/CameraController.swift](file://apps/ios/Sources/Camera/CameraController.swift#L6-L354)

### 位置自动化与后台行为
- 授权策略：支持 Off/WhileUsing/Always 三种模式；从 WhenInUse 升级到 Always 需二次授权。
- 一次性定位：带精度与超时/年龄策略；显著位置变化监听用于后台移动事件。
- 后台限制：后台仅允许显著位置变化；前台恢复后进行健康检查与必要断线重连。

```mermaid
flowchart TD
Mode["选择位置模式"] --> Check{"服务可用？"}
Check --> |否| Deny["拒绝/提示"]
Check --> |是| Auth["请求授权"]
Auth --> Status{"授权状态"}
Status --> |NotDetermined| Request["请求权限"]
Status --> |Authorized| OK["允许使用"]
Status --> |Denied/Restricted| Deny
OK --> OneShot["一次性定位/显著变化"]
OneShot --> Back{"后台？"}
Back --> |是| Sig["显著位置变化触发"]
Back --> |否| Fore["前台直接上报"]
```

图表来源
- [apps/ios/Sources/Location/LocationService.swift](file://apps/ios/Sources/Location/LocationService.swift#L34-L72)
- [apps/ios/Sources/Location/LocationService.swift](file://apps/ios/Sources/Location/LocationService.swift#L87-L112)
- [apps/ios/Sources/Model/NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L300-L375)

章节来源
- [apps/ios/Sources/Location/LocationService.swift](file://apps/ios/Sources/Location/LocationService.swift#L5-L179)
- [apps/ios/Sources/Model/NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L300-L375)

### 能力路由与命令分发
- 路由器职责：根据命令前缀分派到具体处理器；未知命令返回无效请求错误；处理器不可用返回节点不可用。
- 背景限制：canvas.*、camera.*、screen.*、talk.* 在后台受限，返回背景不可用错误。

```mermaid
classDiagram
class NodeCapabilityRouter {
-handlers : [String : Handler]
+handle(request) BridgeInvokeResponse
}
class NodeAppModel {
+handleInvoke(req) BridgeInvokeResponse
+isBackgroundRestricted(cmd) Bool
}
NodeAppModel --> NodeCapabilityRouter : "调用路由"
```

图表来源
- [apps/ios/Sources/Capabilities/NodeCapabilityRouter.swift](file://apps/ios/Sources/Capabilities/NodeCapabilityRouter.swift#L4-L26)
- [apps/ios/Sources/Model/NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L715-L761)

章节来源
- [apps/ios/Sources/Capabilities/NodeCapabilityRouter.swift](file://apps/ios/Sources/Capabilities/NodeCapabilityRouter.swift#L4-L26)
- [apps/ios/Sources/Model/NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L715-L761)

### 设置与调试
- 配对与连接：支持配对码解析、手动主机/端口/TLS、发现日志、调试状态显示。
- 功能开关：Voice Wake、Talk Mode、相机、位置、防休眠、分享指令等。
- 设备信息：名称、实例 ID、设备型号、平台版本、OpenClaw 版本。

章节来源
- [apps/ios/Sources/Settings/SettingsTab.swift](file://apps/ios/Sources/Settings/SettingsTab.swift#L9-L509)
- [apps/ios/Sources/Model/NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L515-L520)

## 依赖关系分析
- 模块耦合：NodeAppModel 作为中枢，依赖 GatewayConnectionController、ScreenController、CameraController、VoiceWakeManager、LocationService 等；能力通过 NodeCapabilityRouter 分发。
- 外部依赖：OpenClawKit、SwabbleKit、AVFoundation、Speech、CoreLocation、WebKit、UserNotifications 等框架。
- 配置与构建：project.yml 定义目标、依赖、Info.plist 字段与 entitlements；Signing.xcconfig 与 LocalSigning.xcconfig 支持本地/团队签名；fastlane/Fastfile 提供 TestFlight 上传与元数据同步。

```mermaid
graph LR
NAM["NodeAppModel"] --> GC["GatewayConnectionController"]
NAM --> SC["ScreenController"]
NAM --> CC["CameraController"]
NAM --> VWM["VoiceWakeManager"]
NAM --> LS["LocationService"]
NAM --> CR["NodeCapabilityRouter"]
GC --> OCK["OpenClawKit"]
SC --> OCK
CC --> OCK
VWM --> OCK
LS --> OCK
CR --> OCK
```

图表来源
- [apps/ios/Sources/Model/NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L47-L120)
- [apps/ios/Sources/Gateway/GatewayConnectionController.swift](file://apps/ios/Sources/Gateway/GatewayConnectionController.swift#L1-L18)
- [apps/ios/Sources/Screen/ScreenController.swift](file://apps/ios/Sources/Screen/ScreenController.swift#L1-L4)
- [apps/ios/Sources/Camera/CameraController.swift](file://apps/ios/Sources/Camera/CameraController.swift#L1-L4)
- [apps/ios/Sources/Voice/VoiceWakeManager.swift](file://apps/ios/Sources/Voice/VoiceWakeManager.swift#L1-L6)
- [apps/ios/Sources/Location/LocationService.swift](file://apps/ios/Sources/Location/LocationService.swift#L1-L3)
- [apps/ios/Sources/Capabilities/NodeCapabilityRouter.swift](file://apps/ios/Sources/Capabilities/NodeCapabilityRouter.swift#L1-L2)

章节来源
- [apps/ios/project.yml](file://apps/ios/project.yml#L1-L324)
- [apps/ios/Signing.xcconfig](file://apps/ios/Signing.xcconfig#L1-L21)
- [apps/ios/LocalSigning.xcconfig.example](file://apps/ios/LocalSigning.xcconfig.example#L1-L16)
- [apps/ios/fastlane/Fastfile](file://apps/ios/fastlane/Fastfile#L87-L167)

## 性能考虑
- Canvas 加载与快照：优先使用本地 scaffold，避免远程环回加载；快照支持缩放与格式选择，降低传输体积。
- 相机输出：默认限制最大宽度与质量范围，避免大体积 base64；录视频默认短时长，MP4 转码优化网络传输。
- 后台保活：引入后台租约与抑制策略，减少后台频繁重连；Talk 后台可选常驻，注意功耗。
- 语音唤醒：识别任务与音频 Tap 在主线程安全生命周期内管理，避免死锁与长时间占用。

[本节为通用指导，无需特定文件引用]

## 故障排查指南
- 构建与签名基线：重新生成工程、核对团队与 Bundle ID、检查推送能力与 APNs 注册环境。
- 网关状态：查看“网关”设置页状态文本、服务器名与远端地址；若显示配对/认证阻塞，先完成配对再重连。
- 发现与网络：启用“发现调试日志”，查看“发现日志”；必要时切换手动主机/端口/TLS；检查本地网络权限。
- 调试子系统：Xcode 控制台过滤 ai.openclaw.ios、GatewayDiag、APNs registration failed。
- 背景期望：优先在前台复现，再验证后台切回后的重连与恢复。

章节来源
- [apps/ios/README.md](file://apps/ios/README.md#L120-L142)

## 结论
OpenClaw iOS 节点应用以 NodeAppModel 为核心，结合 GatewayConnectionController 实现稳健的 Bonjour 发现与 TLS 信任机制，配合 Canvas、相机、语音与位置等能力，满足前台与部分后台场景需求。通过严格的权限模型与后台保活策略，在 iOS 平台限制下提供可靠的自动化与交互体验。未来工作重点在于进一步硬化唤醒/重连、减少后台限制与提升稳定性。

[本节为总结性内容，无需特定文件引用]

## 附录

### iOS 权限模型与安全限制
- 麦克风/语音识别：Voice Wake 与 Talk 共享麦克风，Talk 开启时暂停 Voice Wake；模拟器不支持语音唤醒。
- 相机/相册：拍照/录视频前检查权限；录视频可选音频。
- 位置：支持 Off/WhileUsing/Always；后台仅显著位置变化；一次性定位支持精度与超时/年龄策略。
- 本地网络：Bonjour 服务声明 _openclaw-gw._tcp；NSBonjourServices 与 NSLocalNetworkUsageDescription。
- 推送通知：注册远程通知，APNs 环境随构建变体（Debug 使用沙盒），发布版使用生产环境。

章节来源
- [apps/ios/project.yml](file://apps/ios/project.yml#L120-L133)
- [apps/ios/README.md](file://apps/ios/README.md#L53-L61)
- [apps/ios/Sources/Voice/VoiceWakeManager.swift](file://apps/ios/Sources/Voice/VoiceWakeManager.swift#L169-L177)
- [apps/ios/Sources/Location/LocationService.swift](file://apps/ios/Sources/Location/LocationService.swift#L34-L54)

### 开发与部署指南
- 本地开发：安装 pnpm、xcodegen，执行脚本生成工程并打开；本地签名可通过 LocalSigning.xcconfig 覆盖。
- Fastlane：提供 TestFlight Beta 上传与元数据同步；支持从 Keychain 加载 ASC Key，自动解析团队 ID。
- App Store 发布：当前内部路径未包含 App Store 流程；如需发布，需补充 App Store Connect 配置与元数据。

章节来源
- [apps/ios/README.md](file://apps/ios/README.md#L21-L61)
- [apps/ios/fastlane/Fastfile](file://apps/ios/fastlane/Fastfile#L87-L167)
- [apps/ios/Signing.xcconfig](file://apps/ios/Signing.xcconfig#L1-L21)
- [apps/ios/LocalSigning.xcconfig.example](file://apps/ios/LocalSigning.xcconfig.example#L1-L16)