# Canvas 表面渲染

<cite>
**本文引用的文件**
- [apps/ios/Sources/Screen/ScreenController.swift](file://apps/ios/Sources/Screen/ScreenController.swift)
- [apps/ios/Sources/Screen/ScreenWebView.swift](file://apps/ios/Sources/Screen/ScreenWebView.swift)
- [apps/ios/Sources/Screen/ScreenRecordService.swift](file://apps/ios/Sources/Screen/ScreenRecordService.swift)
- [apps/ios/Sources/Model/NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift)
- [apps/ios/Sources/RootCanvas.swift](file://apps/ios/Sources/RootCanvas.swift)
- [apps/ios/Sources/Screen/ScreenTab.swift](file://apps/ios/Sources/Screen/ScreenTab.swift)
- [apps/ios/Tests/ScreenControllerTests.swift](file://apps/ios/Tests/ScreenControllerTests.swift)
- [apps/android/app/src/main/java/ai/openclaw/app/ui/CanvasScreen.kt](file://apps/android/app/src/main/java/ai/openclaw/app/ui/CanvasScreen.kt)
- [apps/android/app/src/main/java/ai/openclaw/app/node/CanvasController.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CanvasController.kt)
- [apps/macos/Sources/OpenClaw/CanvasManager.swift](file://apps/macos/Sources/OpenClaw/CanvasManager.swift)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UICommands.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UICommands.swift)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIAction.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIAction.swift)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/ScreenCommands.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/ScreenCommands.swift)
- [apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js](file://apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js)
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
本文件系统性阐述 Canvas 表面渲染系统，覆盖以下方面：
- Canvas 渲染引擎：A2UI 消息处理、视图更新机制与状态管理
- Web 视图集成：iOS（WKWebView）、Android（WebView）与 macOS（原生窗口）的桥接与生命周期
- 屏幕录制与远程控制：录制参数、写入管线、跨平台控制通道与自动导航
- 安全策略与权限：本地网络 URL 校验、深链拦截与调试状态开关
- 性能优化与开发调试：快照压缩、帧率限制、事件节流与日志追踪

## 项目结构
Canvas 在多端通过 WebView/原生窗口承载 A2UI 内容，并由统一的消息协议驱动渲染与交互。

```mermaid
graph TB
subgraph "iOS"
IOS_ScreenController["ScreenController<br/>导航/快照/调试状态"]
IOS_ScreenWebView["ScreenWebView<br/>WKWebView 协作器"]
IOS_ScreenRecordService["ScreenRecordService<br/>ReplayKit 录制"]
end
subgraph "Android"
AND_CanvasScreen["CanvasScreen<br/>Compose 承载 WebView"]
AND_CanvasController["CanvasController<br/>导航/快照/调试状态"]
end
subgraph "macOS"
MAC_CanvasManager["CanvasManager<br/>面板展示/自动导航"]
end
subgraph "共享层"
Shared_A2UICommands["CanvasA2UICommands<br/>推送/重置命令"]
Shared_A2UIAction["CanvasA2UIAction<br/>动作上下文/格式化"]
Shared_BootstrapJS["bootstrap.js<br/>A2UI Host/Lit 组件"]
Shared_ScreenCommands["ScreenCommands<br/>屏幕命令定义"]
end
IOS_ScreenController --> IOS_ScreenWebView
IOS_ScreenController --> IOS_ScreenRecordService
AND_CanvasScreen --> AND_CanvasController
MAC_CanvasManager --> Shared_BootstrapJS
Shared_A2UICommands --> Shared_BootstrapJS
Shared_A2UIAction --> Shared_BootstrapJS
Shared_ScreenCommands --> IOS_ScreenRecordService
Shared_ScreenCommands --> AND_CanvasController
```

图表来源
- [apps/ios/Sources/Screen/ScreenController.swift](file://apps/ios/Sources/Screen/ScreenController.swift#L1-L268)
- [apps/ios/Sources/Screen/ScreenWebView.swift](file://apps/ios/Sources/Screen/ScreenWebView.swift#L1-L23)
- [apps/ios/Sources/Screen/ScreenRecordService.swift](file://apps/ios/Sources/Screen/ScreenRecordService.swift#L1-L352)
- [apps/android/app/src/main/java/ai/openclaw/app/ui/CanvasScreen.kt](file://apps/android/app/src/main/java/ai/openclaw/app/ui/CanvasScreen.kt#L1-L42)
- [apps/android/app/src/main/java/ai/openclaw/app/node/CanvasController.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CanvasController.kt#L1-L273)
- [apps/macos/Sources/OpenClaw/CanvasManager.swift](file://apps/macos/Sources/OpenClaw/CanvasManager.swift#L1-L343)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UICommands.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UICommands.swift#L1-L27)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIAction.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIAction.swift#L1-L105)
- [apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js](file://apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js#L1-L550)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/ScreenCommands.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/ScreenCommands.swift#L1-L27)

章节来源
- [apps/ios/Sources/RootCanvas.swift](file://apps/ios/Sources/RootCanvas.swift#L1-L465)
- [apps/ios/Sources/Screen/ScreenTab.swift](file://apps/ios/Sources/Screen/ScreenTab.swift#L1-L27)

## 核心组件
- iOS ScreenController：负责 WebView 导航、快照生成、调试状态注入与 A2UI 就绪检测
- Android CanvasController：负责 WebView 导航、快照生成、调试状态注入与参数解析
- macOS CanvasManager：负责 Canvas 面板展示、自动导航到网关推送的 A2UI 地址、调试状态刷新
- 共享 A2UI 命令与动作：定义 canvas.a2ui.push/reset 与动作上下文格式化
- bootstrap.js：A2UI Host 组件，处理消息、派发用户动作、桥接到原生
- 屏幕录制服务：iOS 使用 ReplayKit，Android/macOS 通过网关或应用内流程实现

章节来源
- [apps/ios/Sources/Screen/ScreenController.swift](file://apps/ios/Sources/Screen/ScreenController.swift#L1-L268)
- [apps/android/app/src/main/java/ai/openclaw/app/node/CanvasController.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CanvasController.kt#L1-L273)
- [apps/macos/Sources/OpenClaw/CanvasManager.swift](file://apps/macos/Sources/OpenClaw/CanvasManager.swift#L1-L343)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UICommands.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UICommands.swift#L1-L27)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIAction.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIAction.swift#L1-L105)
- [apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js](file://apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js#L1-L550)

## 架构总览
Canvas 渲染采用“消息驱动 + 平台桥接”的模式：
- 应用侧通过命令推送 A2UI 消息，A2UI Host 解析并渲染为可交互界面
- 用户在 Canvas 中触发的动作被序列化并通过原生桥发送至应用层
- 应用层根据动作类型执行业务逻辑（如屏幕录制、导航等），并将结果回推渲染

```mermaid
sequenceDiagram
participant App as "应用层"
participant Host as "A2UI Host<br/>bootstrap.js"
participant Native as "原生桥接"
participant GW as "网关/远程通道"
App->>Host : "canvas.a2ui.push" 推送消息数组
Host->>Host : "processMessages()" 渲染表面
Host-->>App : "getSurfaces()" 返回表面列表
App->>Native : "注册消息处理器/JS 接口"
GW-->>App : "推送 A2UI 地址/快照"
App->>Host : "自动导航到 A2UI 地址"
App->>Native : "屏幕录制/快照请求"
Native-->>App : "返回录制数据/快照"
```

图表来源
- [apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js](file://apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js#L336-L508)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UICommands.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UICommands.swift#L1-L27)
- [apps/macos/Sources/OpenClaw/CanvasManager.swift](file://apps/macos/Sources/OpenClaw/CanvasManager.swift#L140-L200)
- [apps/ios/Sources/Model/NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L1030-L1059)

## 详细组件分析

### iOS 屏幕控制器与 WebView 集成
- 导航与安全：支持本地文件/HTTP/HTTPS；对本地回环地址进行隔离，避免从远程网关加载
- 调试状态：通过注入脚本显示网关状态标题/副标题
- 快照：基于 WKWebView 截图，支持 PNG/JPEG 及质量控制
- A2UI 就绪检测：轮询判断 openclawA2UI 是否可用
- 屏幕录制：通过 ScreenRecordService 使用 ReplayKit 写入 MP4，支持音频与帧率限制

```mermaid
classDiagram
class ScreenController {
+string urlString
+string? errorText
+navigate(to)
+reload()
+eval(javaScript)
+snapshotPNGBase64(maxWidth)
+snapshotBase64(maxWidth, format, quality)
+waitForA2UIReady(timeoutMs)
+attachWebView(webView)
+detachWebView(webView)
+isLocalNetworkCanvasURL(url)
+parseA2UIActionBody(body)
}
class ScreenWebView {
+controller : ScreenController
+makeUIView(context)
+updateUIView(view, context)
+dismantleUIView(view, coordinator)
}
class ScreenRecordService {
+record(screenIndex, durationMs, fps, includeAudio, outPath)
-prepareWriter(...)
-handleVideoSample(...)
-handleAudioSample(...)
-finishWriting(...)
}
ScreenController --> ScreenWebView : "持有/更新"
ScreenController --> ScreenRecordService : "调用录制"
```

图表来源
- [apps/ios/Sources/Screen/ScreenController.swift](file://apps/ios/Sources/Screen/ScreenController.swift#L1-L268)
- [apps/ios/Sources/Screen/ScreenWebView.swift](file://apps/ios/Sources/Screen/ScreenWebView.swift#L1-L23)
- [apps/ios/Sources/Screen/ScreenRecordService.swift](file://apps/ios/Sources/Screen/ScreenRecordService.swift#L1-L352)

章节来源
- [apps/ios/Sources/Screen/ScreenController.swift](file://apps/ios/Sources/Screen/ScreenController.swift#L28-L118)
- [apps/ios/Sources/Screen/ScreenRecordService.swift](file://apps/ios/Sources/Screen/ScreenRecordService.swift#L44-L102)
- [apps/ios/Tests/ScreenControllerTests.swift](file://apps/ios/Tests/ScreenControllerTests.swift#L69-L87)

### Android WebView 集成与 Canvas 控制器
- Compose 承载 WebView 生命周期管理，销毁时移除 JS 接口与停止加载
- CanvasController 提供导航、调试状态注入、JS 评估与快照（PNG/JPEG）
- 参数解析：支持 url、maxWidth、format、quality 等

```mermaid
flowchart TD
Start(["进入 CanvasScreen"]) --> Attach["绑定 WebView<br/>注册 JS 接口"]
Attach --> Navigate["CanvasController.navigate(url)"]
Navigate --> Eval["CanvasController.eval(js)"]
Navigate --> Snapshot["CanvasController.snapshotBase64/format/quality/maxWidth"]
Snapshot --> Dispose["页面销毁/退出时清理"]
Dispose --> End(["结束"])
```

图表来源
- [apps/android/app/src/main/java/ai/openclaw/app/ui/CanvasScreen.kt](file://apps/android/app/src/main/java/ai/openclaw/app/ui/CanvasScreen.kt#L26-L42)
- [apps/android/app/src/main/java/ai/openclaw/app/node/CanvasController.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CanvasController.kt#L55-L180)

章节来源
- [apps/android/app/src/main/java/ai/openclaw/app/ui/CanvasScreen.kt](file://apps/android/app/src/main/java/ai/openclaw/app/ui/CanvasScreen.kt#L1-L42)
- [apps/android/app/src/main/java/ai/openclaw/app/node/CanvasController.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CanvasController.kt#L1-L273)

### macOS Canvas 面板与自动导航
- CanvasManager 管理面板生命周期与锚点定位，支持默认锚点或鼠标位置
- 自动导航：监听网关推送，解析 A2UI 地址并在面板可见时跳转
- 调试状态：根据连接模式显示标题/副标题

```mermaid
sequenceDiagram
participant GW as "网关"
participant CM as "CanvasManager"
participant WC as "CanvasWindowController"
GW-->>CM : "推送 canvasHostUrl"
CM->>CM : "resolveA2UIHostUrl()"
CM->>WC : "maybeAutoNavigateToA2UI()"
WC-->>WC : "load(target)"
```

图表来源
- [apps/macos/Sources/OpenClaw/CanvasManager.swift](file://apps/macos/Sources/OpenClaw/CanvasManager.swift#L140-L200)
- [apps/macos/Sources/OpenClaw/CanvasManager.swift](file://apps/macos/Sources/OpenClaw/CanvasManager.swift#L231-L235)

章节来源
- [apps/macos/Sources/OpenClaw/CanvasManager.swift](file://apps/macos/Sources/OpenClaw/CanvasManager.swift#L1-L343)

### A2UI 消息处理与动作桥接
- 命令：canvas.a2ui.push/reset，支持 JSONL 别名
- 动作上下文：包含会话、表面、组件与上下文 JSON，支持标签值清洗与紧凑 JSON
- Host：接收消息数组，渲染为多个表面；捕获用户动作并桥接原生
- 平台差异：iOS 使用 WKScriptMessageHandler，Android 使用 WebView.addJavascriptInterface

```mermaid
classDiagram
class CanvasA2UICommands {
<<enum>>
+push
+pushJSONL
+reset
}
class CanvasA2UIAction {
+extractActionName(dict)
+sanitizeTagValue(str)
+compactJSON(obj)
+formatAgentMessage(ctx)
+jsDispatchA2UIActionStatus(id, ok, error)
}
class BootstrapJS {
+applyMessages(messages)
+reset()
+connectedCallback()
+disconnectedCallback()
}
CanvasA2UICommands --> BootstrapJS : "命令驱动"
CanvasA2UIAction --> BootstrapJS : "动作上下文/格式化"
```

图表来源
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UICommands.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UICommands.swift#L1-L27)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIAction.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIAction.swift#L1-L105)
- [apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js](file://apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js#L336-L508)

章节来源
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UICommands.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UICommands.swift#L1-L27)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIAction.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIAction.swift#L1-L105)
- [apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js](file://apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js#L1-L550)

### 屏幕录制与远程控制
- iOS：使用 ReplayKit 捕获视频/AAC，AVAssetWriter 写入 MP4；支持帧率限制与音频开关
- Android/macOS：通过网关推送或应用内命令触发录制/快照，返回二进制或 Base64 数据
- 远程控制：macOS CanvasManager 监听网关状态，自动导航到 A2UI 地址，实现跨设备同步

```mermaid
flowchart TD
Req["应用发起录制请求"] --> Parse["解析参数<br/>screenIndex/duration/fps/audio"]
Parse --> Clamp["速率限制/参数校验"]
Clamp --> Start["启动捕获/写入器"]
Start --> Loop["采样循环<br/>视频/音频"]
Loop --> Stop["停止捕获/完成写入"]
Stop --> Done["返回输出路径/数据"]
```

图表来源
- [apps/ios/Sources/Screen/ScreenRecordService.swift](file://apps/ios/Sources/Screen/ScreenRecordService.swift#L44-L102)
- [apps/ios/Sources/Model/NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L1030-L1059)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/ScreenCommands.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/ScreenCommands.swift#L1-L27)

章节来源
- [apps/ios/Sources/Screen/ScreenRecordService.swift](file://apps/ios/Sources/Screen/ScreenRecordService.swift#L1-L352)
- [apps/ios/Sources/Model/NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L1030-L1059)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/ScreenCommands.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/ScreenCommands.swift#L1-L27)

## 依赖关系分析
- 平台耦合度：iOS/macOS 主要依赖 WKWebView/原生窗口；Android 依赖 WebView
- 共享协议：A2UI 命令与动作在多端一致，确保跨平台一致性
- 外部依赖：ReplayKit（iOS）、AVFoundation（iOS）、Lit/A2UI 组件（Web）

```mermaid
graph LR
Shared["共享层<br/>A2UI 命令/动作/Host"] --> iOS["iOS<br/>ScreenController/WKWebView"]
Shared --> Android["Android<br/>CanvasController/WebView"]
Shared --> macOS["macOS<br/>CanvasManager/窗口"]
iOS --> ReplayKit["ReplayKit/AVFoundation"]
Android --> WebView["Android WebView"]
macOS --> Window["原生窗口/面板"]
```

图表来源
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UICommands.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UICommands.swift#L1-L27)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIAction.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIAction.swift#L1-L105)
- [apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js](file://apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js#L1-L550)
- [apps/ios/Sources/Screen/ScreenController.swift](file://apps/ios/Sources/Screen/ScreenController.swift#L1-L268)
- [apps/android/app/src/main/java/ai/openclaw/app/node/CanvasController.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CanvasController.kt#L1-L273)
- [apps/macos/Sources/OpenClaw/CanvasManager.swift](file://apps/macos/Sources/OpenClaw/CanvasManager.swift#L1-L343)

## 性能考量
- 快照压缩与尺寸裁剪：iOS/macOS 优先使用原生编码；Android 通过 Bitmap 缩放与压缩
- 帧率与时长限制：iOS 录制对 FPS 与时长进行钳制，避免资源浪费
- UI 更新节流：A2UI Host 在收到消息后批量渲染并请求更新，减少重绘次数
- 调试状态开销：仅在启用调试时注入状态脚本，避免影响生产性能

章节来源
- [apps/ios/Sources/Screen/ScreenController.swift](file://apps/ios/Sources/Screen/ScreenController.swift#L129-L160)
- [apps/android/app/src/main/java/ai/openclaw/app/node/CanvasController.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CanvasController.kt#L155-L180)
- [apps/ios/Sources/Screen/ScreenRecordService.swift](file://apps/ios/Sources/Screen/ScreenRecordService.swift#L88-L92)
- [apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js](file://apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js#L484-L496)

## 故障排查指南
- A2UI 就绪失败：检查 waitForA2UIReady 返回值，确认页面已加载并暴露 openclawA2UI.applyMessages
- 本地网络 URL 加载异常：确认 isLocalNetworkCanvasURL 判定逻辑，避免回环地址误判
- 录制无画面：检查 prepareWriter 成功、writer.startWriting 与至少一帧视频
- Android 快照为空：确认 WebView 已绘制且尺寸有效，必要时缩放后再压缩
- macOS 自动导航未生效：确认 Canvas 面板可见、lastAutoA2UIUrl 未重复、resolveA2UIHostUrl 有效

章节来源
- [apps/ios/Sources/Screen/ScreenController.swift](file://apps/ios/Sources/Screen/ScreenController.swift#L97-L118)
- [apps/ios/Tests/ScreenControllerTests.swift](file://apps/ios/Tests/ScreenControllerTests.swift#L69-L87)
- [apps/ios/Sources/Screen/ScreenRecordService.swift](file://apps/ios/Sources/Screen/ScreenRecordService.swift#L207-L263)
- [apps/android/app/src/main/java/ai/openclaw/app/node/CanvasController.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CanvasController.kt#L182-L192)
- [apps/macos/Sources/OpenClaw/CanvasManager.swift](file://apps/macos/Sources/OpenClaw/CanvasManager.swift#L185-L195)

## 结论
Canvas 表面渲染系统以 A2UI 为核心，通过统一命令与动作协议在多端实现一致的 UI 渲染与交互。平台差异通过 WebView/原生窗口桥接，结合屏幕录制与远程控制能力，形成完整的跨设备同步与可视化体验。遵循本文的安全策略、性能优化与调试建议，可获得稳定高效的 Canvas 实现。

## 附录
- 开发指南
  - 新增 A2UI 命令：在 CanvasA2UICommands 中添加枚举项，并在 Host 中处理
  - 扩展动作上下文：使用 CanvasA2UIAction.formatAgentMessage 输出结构化日志
  - 平台桥接：iOS 使用 WKScriptMessageHandler，Android 使用 addJavascriptInterface
- 调试技巧
  - 启用 Canvas 调试状态：通过存储键切换，观察网关状态与连接模式
  - A2UI 就绪检测：等待 openclawA2UI.applyMessages 可用后再推送消息
- 性能调优建议
  - 控制快照质量与最大宽度，降低传输与渲染成本
  - 录制时限制 FPS 与时长，避免高负载
  - 批量渲染与去抖：合并多次消息更新，减少 UI 抖动