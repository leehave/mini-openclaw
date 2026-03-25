# iOS 节点

<cite>
**本文引用的文件**
- [apps/ios/README.md](file://apps/ios/README.md)
- [apps/ios/project.yml](file://apps/ios/project.yml)
- [apps/ios/Sources/Model/NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift)
- [apps/ios/Sources/Screen/ScreenController.swift](file://apps/ios/Sources/Screen/ScreenController.swift)
- [apps/ios/Sources/Voice/VoiceWakeManager.swift](file://apps/ios/Sources/Voice/VoiceWakeManager.swift)
- [apps/ios/Sources/LiveActivity/LiveActivityManager.swift](file://apps/ios/Sources/LiveActivity/LiveActivityManager.swift)
- [apps/ios/Sources/LiveActivity/OpenClawActivityAttributes.swift](file://apps/ios/Sources/LiveActivity/OpenClawActivityAttributes.swift)
- [apps/ios/ActivityWidget/OpenClawLiveActivity.swift](file://apps/ios/ActivityWidget/OpenClawLiveActivity.swift)
- [apps/ios/Sources/OpenClawApp.swift](file://apps/ios/Sources/OpenClawApp.swift)
- [apps/ios/Sources/Gateway/GatewayConnectionController.swift](file://apps/ios/Sources/Gateway/GatewayConnectionController.swift)
</cite>

## 目录
1. [简介](#简介)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [组件详解](#组件详解)
6. [依赖关系分析](#依赖关系分析)
7. [性能与后台行为](#性能与后台行为)
8. [故障排查指南](#故障排查指南)
9. [结论](#结论)
10. [附录：集成与权限配置](#附录集成与权限配置)

## 简介
本文件面向 iOS 平台“节点”应用，系统性梳理设备配对流程、Canvas 表面渲染、语音触发（Voice Wake）、LiveActivity 实时活动等关键能力，并结合 iOS 权限模型与后台执行限制，给出生命周期管理、推送通知、离线策略、设备间同步、数据加密与隐私保护建议，以及集成与体验优化策略。

## 项目结构
iOS 节点应用位于 apps/ios，采用 Swift 6、Xcode 16+、基于 XcodeGen 的工程配置。核心模块包括：
- 应用入口与场景生命周期：OpenClawApp、NodeAppModel
- Canvas 渲染与交互：ScreenController、WebView 集成
- 语音触发：VoiceWakeManager（基于 SFSpeech）
- 实时活动：LiveActivityManager、OpenClawActivityAttributes、ActivityWidget
- 网关连接与能力路由：GatewayConnectionController、NodeAppModel 中的能力分发
- 权限与后台任务：Info.plist 声明、BGTaskScheduler、后台保活与重连策略

```mermaid
graph TB
A["OpenClawApp<br/>应用入口"] --> B["NodeAppModel<br/>状态/会话/能力路由"]
B --> C["ScreenController<br/>Canvas 渲染/快照/脚本执行"]
B --> D["VoiceWakeManager<br/>语音触发"]
B --> E["LiveActivityManager<br/>实时活动"]
B --> F["GatewayConnectionController<br/>网关连接/权限上报"]
E --> G["OpenClawActivityAttributes<br/>活动属性/状态"]
E --> H["OpenClawLiveActivity<br/>小组件视图"]
```

图表来源
- [apps/ios/Sources/OpenClawApp.swift](file://apps/ios/Sources/OpenClawApp.swift#L104-L136)
- [apps/ios/Sources/Model/NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L1-L220)
- [apps/ios/Sources/Screen/ScreenController.swift](file://apps/ios/Sources/Screen/ScreenController.swift#L1-L120)
- [apps/ios/Sources/Voice/VoiceWakeManager.swift](file://apps/ios/Sources/Voice/VoiceWakeManager.swift#L1-L120)
- [apps/ios/Sources/LiveActivity/LiveActivityManager.swift](file://apps/ios/Sources/LiveActivity/LiveActivityManager.swift#L1-L60)
- [apps/ios/Sources/LiveActivity/OpenClawActivityAttributes.swift](file://apps/ios/Sources/LiveActivity/OpenClawActivityAttributes.swift#L1-L45)
- [apps/ios/ActivityWidget/OpenClawLiveActivity.swift](file://apps/ios/ActivityWidget/OpenClawLiveActivity.swift#L1-L33)
- [apps/ios/Sources/Gateway/GatewayConnectionController.swift](file://apps/ios/Sources/Gateway/GatewayConnectionController.swift#L875-L896)

章节来源
- [apps/ios/project.yml](file://apps/ios/project.yml#L1-L144)
- [apps/ios/README.md](file://apps/ios/README.md#L1-L142)

## 核心组件
- 应用模型与会话管理：NodeAppModel 统一维护“节点”和“操作者”两类网关会话，负责健康监测、后台保活、权限协调、命令路由与错误处理。
- Canvas 渲染与交互：ScreenController 提供导航、默认画布加载、调试状态注入、快照与 JS 评估，支持本地资源与远程 URL。
- 语音触发：VoiceWakeManager 管理麦克风与语音识别授权、音频引擎、识别回调与命令提取，支持与其他音频子系统（如 Talk）互斥。
- 实时活动：LiveActivityManager 管理 Activity 启动、状态更新与重复实例清理；小组件通过 OpenClawLiveActivity 展示。
- 网关连接与权限：GatewayConnectionController 汇总当前权限状态并上报；OpenClawApp 注册后台刷新任务以唤醒恢复。

章节来源
- [apps/ios/Sources/Model/NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L90-L220)
- [apps/ios/Sources/Screen/ScreenController.swift](file://apps/ios/Sources/Screen/ScreenController.swift#L1-L120)
- [apps/ios/Sources/Voice/VoiceWakeManager.swift](file://apps/ios/Sources/Voice/VoiceWakeManager.swift#L130-L220)
- [apps/ios/Sources/LiveActivity/LiveActivityManager.swift](file://apps/ios/Sources/LiveActivity/LiveActivityManager.swift#L1-L60)
- [apps/ios/Sources/Gateway/GatewayConnectionController.swift](file://apps/ios/Sources/Gateway/GatewayConnectionController.swift#L875-L896)
- [apps/ios/Sources/OpenClawApp.swift](file://apps/ios/Sources/OpenClawApp.swift#L104-L136)

## 架构总览
下图展示从用户交互到网关调用、再到 Canvas 与实时活动的端到端流程。

```mermaid
sequenceDiagram
participant U as "用户"
participant A as "NodeAppModel"
participant S as "ScreenController"
participant V as "VoiceWakeManager"
participant L as "LiveActivityManager"
participant G as "GatewayConnectionController"
U->>V : "开启语音触发"
V-->>A : "识别到唤醒词"
A->>G : "发送转写文本到网关"
G-->>A : "确认/错误"
A->>S : "根据指令呈现/隐藏/导航 Canvas"
S-->>A : "JS 评估/快照结果"
A->>L : "更新实时活动状态"
L-->>U : "锁屏/小组件显示状态"
```

图表来源
- [apps/ios/Sources/Voice/VoiceWakeManager.swift](file://apps/ios/Sources/Voice/VoiceWakeManager.swift#L160-L220)
- [apps/ios/Sources/Model/NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L715-L761)
- [apps/ios/Sources/Screen/ScreenController.swift](file://apps/ios/Sources/Screen/ScreenController.swift#L120-L160)
- [apps/ios/Sources/LiveActivity/LiveActivityManager.swift](file://apps/ios/Sources/LiveActivity/LiveActivityManager.swift#L92-L124)
- [apps/ios/Sources/Gateway/GatewayConnectionController.swift](file://apps/ios/Sources/Gateway/GatewayConnectionController.swift#L875-L896)

## 组件详解

### 设备配对流程
- 客户端侧：NodeAppModel 在启动或场景激活时，通过网关会话查询待审批请求列表，暂停自动重连以稳定 UI，等待人工批准后恢复。
- 网关侧：设备配对插件周期轮询待审批请求，向客户端推送提示；批准/拒绝通过网关 RPC 完成。
- 流程要点：前台优先、避免后台重连风暴、明确的人机审批窗口。

```mermaid
sequenceDiagram
participant N as "NodeAppModel"
participant GW as "Gateway"
participant P as "配对插件服务"
N->>GW : "查询待审批列表"
GW-->>N : "返回 pending 列表"
N->>N : "暂停自动重连，展示审批 UI"
P->>GW : "轮询待审批请求"
GW-->>P : "返回最新状态"
U->>N : "批准/拒绝"
N->>GW : "提交批准/拒绝"
GW-->>N : "更新状态并断开/恢复"
```

图表来源
- [apps/ios/Sources/Model/NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L106-L135)
- [apps/ios/README.md](file://apps/ios/README.md#L62-L109)

章节来源
- [apps/ios/README.md](file://apps/ios/README.md#L62-L109)
- [apps/ios/Sources/Model/NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L106-L135)

### Canvas 表面渲染与交互
- 导航与默认画布：支持本地 scaffold HTML 与远程 URL；对 loopback 场景进行安全过滤，避免误加载远程内容。
- JS 评估与快照：提供 PNG/JPEG 快照与 JS 字符串评估接口，用于 A2UI 动作反馈与调试。
- A2UI 动作：解析用户在 Canvas 内部点击的动作参数，构造消息上下文并通过网关下发。

```mermaid
flowchart TD
Start(["进入 Canvas 命令"]) --> CheckBG{"是否后台？"}
CheckBG --> |是| Deny["返回后台不可用错误"]
CheckBG --> |否| Parse["解析参数/URL"]
Parse --> Load["加载默认画布或指定 URL"]
Load --> Ready{"页面 ready？"}
Ready --> |是| Eval["JS 评估/快照"]
Ready --> |否| Wait["等待 ready 或超时"]
Eval --> Done(["返回结果"])
Wait --> Done
```

图表来源
- [apps/ios/Sources/Model/NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L827-L849)
- [apps/ios/Sources/Screen/ScreenController.swift](file://apps/ios/Sources/Screen/ScreenController.swift#L28-L70)
- [apps/ios/Sources/Screen/ScreenController.swift](file://apps/ios/Sources/Screen/ScreenController.swift#L97-L118)

章节来源
- [apps/ios/Sources/Screen/ScreenController.swift](file://apps/ios/Sources/Screen/ScreenController.swift#L1-L160)
- [apps/ios/Sources/Model/NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L827-L849)

### 语音触发（Voice Wake）
- 权限与授权：分别请求麦克风与语音识别授权；在模拟器上禁用以规避音频栈问题。
- 音频管线：安装输入 tap 将 PCM 缓冲复制到队列，异步注入识别请求；识别回调在主线程处理。
- 互斥与暂停：当 Talk 模式启用或外部音频捕获需求出现时，暂停语音触发并释放音频会话，结束后恢复。
- 命令提取：基于唤醒词门控规则匹配识别片段，去抖后派发命令。

```mermaid
flowchart TD
S(["开始"]) --> Perm["检查/请求麦克风/语音识别权限"]
Perm --> |失败| Fail["设置状态为拒绝并停止"]
Perm --> |成功| Init["配置 AVAudioSession/AudioEngine"]
Init --> Tap["安装输入 tap 并启动引擎"]
Tap --> Rec["创建识别请求/任务"]
Rec --> Drain["后台队列持续出队缓冲并注入识别"]
Drain --> Result{"识别回调"}
Result --> |错误| Restart["稍后重启识别"]
Result --> |有结果| Match["匹配唤醒词/去抖"]
Match --> Dispatch["派发命令并恢复识别"]
```

图表来源
- [apps/ios/Sources/Voice/VoiceWakeManager.swift](file://apps/ios/Sources/Voice/VoiceWakeManager.swift#L160-L220)
- [apps/ios/Sources/Voice/VoiceWakeManager.swift](file://apps/ios/Sources/Voice/VoiceWakeManager.swift#L238-L299)
- [apps/ios/Sources/Voice/VoiceWakeManager.swift](file://apps/ios/Sources/Voice/VoiceWakeManager.swift#L301-L350)

章节来源
- [apps/ios/Sources/Voice/VoiceWakeManager.swift](file://apps/ios/Sources/Voice/VoiceWakeManager.swift#L1-L220)

### LiveActivity 实时活动
- 生命周期：启动时校验权限，若已存在则复用并清理重复实例；根据连接状态更新内容（连接中/空闲/断开）。
- 内容状态：包含状态文本、是否空闲/断开/连接中及起始时间。
- 小组件：使用 ActivityConfiguration 动态岛适配不同区域布局。

```mermaid
classDiagram
class LiveActivityManager {
+isActive : Bool
+startActivity(agentName, sessionKey)
+handleConnecting()
+handleReconnect()
+handleDisconnect()
-hydrateCurrentAndPruneDuplicates()
-updateCurrent(state)
-connectingState()
-idleState()
-disconnectedState()
}
class OpenClawActivityAttributes {
+agentName : String
+sessionKey : String
<<ContentState>>
}
LiveActivityManager --> OpenClawActivityAttributes : "创建/更新"
```

图表来源
- [apps/ios/Sources/LiveActivity/LiveActivityManager.swift](file://apps/ios/Sources/LiveActivity/LiveActivityManager.swift#L1-L126)
- [apps/ios/Sources/LiveActivity/OpenClawActivityAttributes.swift](file://apps/ios/Sources/LiveActivity/OpenClawActivityAttributes.swift#L1-L45)
- [apps/ios/ActivityWidget/OpenClawLiveActivity.swift](file://apps/ios/ActivityWidget/OpenClawLiveActivity.swift#L1-L33)

章节来源
- [apps/ios/Sources/LiveActivity/LiveActivityManager.swift](file://apps/ios/Sources/LiveActivity/LiveActivityManager.swift#L1-L126)
- [apps/ios/Sources/LiveActivity/OpenClawActivityAttributes.swift](file://apps/ios/Sources/LiveActivity/OpenClawActivityAttributes.swift#L1-L45)
- [apps/ios/ActivityWidget/OpenClawLiveActivity.swift](file://apps/ios/ActivityWidget/OpenClawLiveActivity.swift#L1-L33)

### 推送通知与后台执行
- 注册与令牌：应用启动即注册远程通知；APNs 令牌在网关连接建立后上报。
- 后台刷新：注册 BGAppRefreshTask，按需调度唤醒刷新，记录日志便于排障。
- 保活与重连：场景切换、后台保活租约、健康监测与断线重连策略协同工作，避免后台死连接。

```mermaid
sequenceDiagram
participant App as "OpenClawApp"
participant BG as "BGTaskScheduler"
participant GW as "Gateway"
App->>BG : "注册后台刷新任务"
BG-->>App : "提交/调度成功/失败"
BG->>App : "回调执行"
App->>GW : "尝试恢复/健康检查"
GW-->>App : "连接状态/错误"
```

图表来源
- [apps/ios/Sources/OpenClawApp.swift](file://apps/ios/Sources/OpenClawApp.swift#L104-L136)
- [apps/ios/README.md](file://apps/ios/README.md#L53-L61)

章节来源
- [apps/ios/Sources/OpenClawApp.swift](file://apps/ios/Sources/OpenClawApp.swift#L104-L136)
- [apps/ios/README.md](file://apps/ios/README.md#L53-L61)

### 权限模型与后台限制
- 权限声明：Info.plist 明确相机、麦克风、定位、运动、照片库、Bonjour、本地网络等用途说明。
- 运行时授权：VoiceWakeManager 与 GatewayConnectionController 分别检查并请求授权。
- 后台限制：后台执行受限，Canvas、Camera、Screen、Talk 等命令在后台被限制；后台定位需“始终”授权。

章节来源
- [apps/ios/project.yml](file://apps/ios/project.yml#L120-L133)
- [apps/ios/Sources/Voice/VoiceWakeManager.swift](file://apps/ios/Sources/Voice/VoiceWakeManager.swift#L377-L420)
- [apps/ios/Sources/Gateway/GatewayConnectionController.swift](file://apps/ios/Sources/Gateway/GatewayConnectionController.swift#L875-L896)
- [apps/ios/README.md](file://apps/ios/README.md#L101-L109)

### 离线与设备间同步
- 离线策略：NodeAppModel 在后台场景采用“保活租约 + 健康监测 + 主动断开/重连”的组合，避免后台死连接。
- 同步与会话：主会话键与选中代理 ID 保存在网关设置存储中，跨会话保持一致。
- 会话键：主会话键与代理选择影响分享网关中会话上下文。

章节来源
- [apps/ios/Sources/Model/NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L576-L596)
- [apps/ios/Sources/Model/NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L413-L466)

### 数据加密与隐私
- 加密开关：Info.plist 中关闭“使用非豁免加密”，表明应用不涉及加密出口控制。
- 隐私声明：各权限用途在 Info.plist 中明确说明，符合 App Store 审核要求。
- 建议：生产环境建议启用传输层加密（TLS）与最小化数据采集，遵循平台隐私指引。

章节来源
- [apps/ios/project.yml](file://apps/ios/project.yml#L133-L133)

## 依赖关系分析
- 模块耦合：NodeAppModel 作为中枢，依赖 ScreenController、VoiceWakeManager、LiveActivityManager 与 GatewayConnectionController。
- 外部框架：ActivityKit、WidgetKit、Speech、AVFoundation、WebKit、UserNotifications 等。
- 目标产物：主应用、分享扩展、活动小组件、WatchApp 扩展等。

```mermaid
graph LR
NodeAppModel --> ScreenController
NodeAppModel --> VoiceWakeManager
NodeAppModel --> LiveActivityManager
NodeAppModel --> GatewayConnectionController
LiveActivityManager --> OpenClawActivityAttributes
LiveActivityManager --> OpenClawLiveActivity
```

图表来源
- [apps/ios/Sources/Model/NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L150-L220)
- [apps/ios/Sources/Screen/ScreenController.swift](file://apps/ios/Sources/Screen/ScreenController.swift#L1-L20)
- [apps/ios/Sources/Voice/VoiceWakeManager.swift](file://apps/ios/Sources/Voice/VoiceWakeManager.swift#L80-L120)
- [apps/ios/Sources/LiveActivity/LiveActivityManager.swift](file://apps/ios/Sources/LiveActivity/LiveActivityManager.swift#L1-L40)
- [apps/ios/Sources/Gateway/GatewayConnectionController.swift](file://apps/ios/Sources/Gateway/GatewayConnectionController.swift#L875-L896)

章节来源
- [apps/ios/project.yml](file://apps/ios/project.yml#L38-L224)

## 性能与后台行为
- 后台限制：Canvas、Camera、Screen、Talk 等命令在后台受限；后台定位需“始终”授权。
- 保活策略：场景切换、保活租约、健康监测与主动断开/重连协同，减少后台死连接。
- 资源影响：测试路径强调避免持续高热与过度耗电，建议在后台触发场景中谨慎使用高负载能力。

章节来源
- [apps/ios/README.md](file://apps/ios/README.md#L70-L109)
- [apps/ios/Sources/Model/NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L715-L766)
- [apps/ios/Sources/Model/NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L300-L375)

## 故障排查指南
- 构建与签名基线：重新生成工程、确认团队与 Bundle ID、校验推送能力与 Provisioning。
- 网关状态：在设置中查看网关状态、服务器与远端地址，确认配对/鉴权状态。
- 发现与日志：启用发现调试日志，查看网关侧日志；必要时切换手动主机/端口 + TLS。
- APNs：确认推送能力、主题与签名一致；本地构建注册沙盒环境。
- 背景期望：先在前台复现，再验证后台切换与返回后的重连。

章节来源
- [apps/ios/README.md](file://apps/ios/README.md#L120-L142)

## 结论
iOS 节点应用围绕“前台可靠、后台克制”的设计原则，通过严格的权限模型、健康监测与保活策略，确保在有限后台能力下仍可提供稳定的配对、Canvas、语音触发与实时活动体验。建议在生产环境中进一步强化传输加密、最小化数据采集与隐私合规，并完善后台触发场景的能耗与稳定性测试。

## 附录：集成与权限配置
- 开发与部署
  - 使用 XcodeGen 生成工程，本地/手动签名部署。
  - 本地构建注册 APNs 沙盒；Release 构建使用生产环境。
- 权限配置
  - Info.plist 中声明相机、麦克风、定位、运动、照片库、Bonjour、本地网络等用途描述。
  - 语音触发需麦克风与语音识别授权；后台定位需“始终”授权。
- 用户体验优化
  - 语音触发与 Talk 互斥，避免资源抢占。
  - Canvas 默认画布与远程 URL 加载需注意 loopback 安全过滤。
  - 实时活动状态与小组件动态岛适配，提升连接可见性。

章节来源
- [apps/ios/README.md](file://apps/ios/README.md#L21-L61)
- [apps/ios/project.yml](file://apps/ios/project.yml#L120-L133)
- [apps/ios/Sources/Voice/VoiceWakeManager.swift](file://apps/ios/Sources/Voice/VoiceWakeManager.swift#L146-L158)
- [apps/ios/Sources/Screen/ScreenController.swift](file://apps/ios/Sources/Screen/ScreenController.swift#L28-L70)
- [apps/ios/Sources/LiveActivity/LiveActivityManager.swift](file://apps/ios/Sources/LiveActivity/LiveActivityManager.swift#L92-L124)