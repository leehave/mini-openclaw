# Android 平台支持

<cite>
**本文档引用的文件**
- [apps/android/app/src/main/java/ai/openclaw/app/MainActivity.kt](file://apps/android/app/src/main/java/ai/openclaw/app/MainActivity.kt)
- [apps/android/app/src/main/java/ai/openclaw/app/MainViewModel.kt](file://apps/android/app/src/main/java/ai/openclaw/app/MainViewModel.kt)
- [apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt)
- [apps/android/app/src/main/java/ai/openclaw/app/NodeApp.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeApp.kt)
- [apps/android/app/src/main/java/ai/openclaw/app/NodeForegroundService.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeForegroundService.kt)
- [apps/android/app/src/main/java/ai/openclaw/app/PermissionRequester.kt](file://apps/android/app/src/main/java/ai/openclaw/app/PermissionRequester.kt)
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewayDiscovery.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewayDiscovery.kt)
- [apps/android/app/src/main/java/ai/openclaw/app/chat/ChatController.kt](file://apps/android/app/src/main/java/ai/openclaw/app/chat/ChatController.kt)
- [apps/android/app/src/main/java/ai/openclaw/app/voice/MicCaptureManager.kt](file://apps/android/app/src/main/java/ai/openclaw/app/voice/MicCaptureManager.kt)
- [apps/android/app/src/main/java/ai/openclaw/app/node/CanvasController.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CanvasController.kt)
- [apps/android/app/src/main/java/ai/openclaw/app/node/CameraCaptureManager.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CameraCaptureManager.kt)
- [apps/android/app/src/main/AndroidManifest.xml](file://apps/android/app/src/main/AndroidManifest.xml)
- [apps/android/build.gradle.kts](file://apps/android/build.gradle.kts)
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
本文件面向 Android 平台的 OpenClaw 节点应用，系统性阐述应用架构、功能特性与实现细节，覆盖以下主题：
- 连接标签：设备配对、Bonjour/DNS-SD 本地发现、DNS TXT 记录解析、TLS 指纹验证与信任提示
- 聊天界面：消息流式渲染、会话管理、工具调用挂起状态、错误处理与超时控制
- 语音标签：离线/在线识别、流式转写、队列化发送、TTS 回放、麦克风权限与状态管理
- Canvas 表面：WebView 承载的 A2UI 渲染、调试状态注入、截图与压缩、导航与重载
- 相机/屏幕录制：CameraX 驱动的拍照与视频录制、EXIF 方向旋转、质量与尺寸限制、音频开关
- 后台服务：前台服务常驻、通知栏状态更新、自动重连与手动断开
- 权限管理：相机、录音、短信、位置、通知等权限请求与引导
- 开发与部署：Gradle 插件配置、签名与发布要点（结合仓库内现有文档）

## 项目结构
Android 应用位于 apps/android，采用模块化分层组织：
- 应用入口与生命周期：NodeApp、MainActivity、MainViewModel、NodeForegroundService
- 核心运行时：NodeRuntime 统一编排网关会话、节点事件、Canvas、相机、位置、短信、语音等子系统
- 功能域模块：
  - gateway：网关发现与会话管理
  - chat：聊天控制器
  - voice：语音采集与对话管理
  - node：Canvas 控制器、相机捕获管理器
  - ui：Compose 屏幕（由 MainActivity 引入）
- 权限与安全：PermissionRequester、AndroidManifest.xml 声明权限与前台服务类型

```mermaid
graph TB
subgraph "应用层"
MA["MainActivity<br/>启动与界面"]
VM["MainViewModel<br/>状态桥接"]
APP["NodeApp<br/>Application"]
SVC["NodeForegroundService<br/>前台服务"]
end
subgraph "核心运行时"
RT["NodeRuntime<br/>统一编排"]
GW["GatewayDiscovery<br/>发现与解析"]
CHAT["ChatController<br/>聊天"]
MIC["MicCaptureManager<br/>语音"]
CAN["CanvasController<br/>Canvas/A2UI"]
CAM["CameraCaptureManager<br/>相机/录制"]
end
APP --> RT
MA --> VM
VM --> RT
RT --> GW
RT --> CHAT
RT --> MIC
RT --> CAN
RT --> CAM
MA --> SVC
```

图表来源
- [apps/android/app/src/main/java/ai/openclaw/app/NodeApp.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeApp.kt#L6-L8)
- [apps/android/app/src/main/java/ai/openclaw/app/MainActivity.kt](file://apps/android/app/src/main/java/ai/openclaw/app/MainActivity.kt#L18-L52)
- [apps/android/app/src/main/java/ai/openclaw/app/MainViewModel.kt](file://apps/android/app/src/main/java/ai/openclaw/app/MainViewModel.kt#L13-L202)
- [apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt#L44-L604)
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewayDiscovery.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewayDiscovery.kt#L47-L193)
- [apps/android/app/src/main/java/ai/openclaw/app/chat/ChatController.kt](file://apps/android/app/src/main/java/ai/openclaw/app/chat/ChatController.kt#L21-L102)
- [apps/android/app/src/main/java/ai/openclaw/app/voice/MicCaptureManager.kt](file://apps/android/app/src/main/java/ai/openclaw/app/voice/MicCaptureManager.kt#L39-L127)
- [apps/android/app/src/main/java/ai/openclaw/app/node/CanvasController.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CanvasController.kt#L26-L143)
- [apps/android/app/src/main/java/ai/openclaw/app/node/CameraCaptureManager.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CameraCaptureManager.kt#L44-L160)

章节来源
- [apps/android/app/src/main/java/ai/openclaw/app/NodeApp.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeApp.kt#L6-L26)
- [apps/android/app/src/main/java/ai/openclaw/app/MainActivity.kt](file://apps/android/app/src/main/java/ai/openclaw/app/MainActivity.kt#L18-L63)
- [apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt#L44-L604)
- [apps/android/app/src/main/AndroidManifest.xml](file://apps/android/app/src/main/AndroidManifest.xml#L1-L77)

## 核心组件
- NodeApp：应用入口，持有 NodeRuntime 单例；在 Debug 构建下启用 StrictMode。
- MainActivity：设置窗口装饰适配、权限请求器绑定、相机与短信权限接入、前台服务启动时机控制、Compose 主屏渲染。
- MainViewModel：将 NodeRuntime 的状态与命令暴露给 UI，作为 MVVM 中的 ViewModel。
- NodeRuntime：核心运行时，负责：
  - 网关发现与连接（含 TLS 指纹校验与信任提示）
  - 会话管理（操作者会话与节点会话）
  - Canvas/A2UI 管理（导航、调试状态、重载）
  - 语音与聊天编排（MicCapture、TalkMode、ChatController）
  - 相机、位置、短信、通知、系统、日历、联系人、运动等节点能力调度
- NodeForegroundService：前台服务，持续显示连接状态通知，并根据运行时状态动态更新。
- PermissionRequester：统一的权限请求与引导，支持理由说明与系统设置跳转。
- GatewayDiscovery：基于 DNS-SD/Bonjour 的本地网关发现，解析 TXT 元数据并合并广域域名查询结果。
- ChatController：聊天消息流式渲染、会话切换、工具调用挂起、健康检查与超时控制。
- MicCaptureManager：语音识别、流式转写、队列化发送、TTS 回放、状态与输入电平反馈。
- CanvasController：WebView 承载的 Canvas/A2UI，支持调试状态注入、截图与导航。
- CameraCaptureManager：拍照与录制，支持设备选择、质量/尺寸限制、EXIF 旋转、音频开关。

章节来源
- [apps/android/app/src/main/java/ai/openclaw/app/NodeApp.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeApp.kt#L6-L26)
- [apps/android/app/src/main/java/ai/openclaw/app/MainActivity.kt](file://apps/android/app/src/main/java/ai/openclaw/app/MainActivity.kt#L18-L63)
- [apps/android/app/src/main/java/ai/openclaw/app/MainViewModel.kt](file://apps/android/app/src/main/java/ai/openclaw/app/MainViewModel.kt#L13-L202)
- [apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt#L44-L923)
- [apps/android/app/src/main/java/ai/openclaw/app/NodeForegroundService.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeForegroundService.kt#L20-L159)
- [apps/android/app/src/main/java/ai/openclaw/app/PermissionRequester.kt](file://apps/android/app/src/main/java/ai/openclaw/app/PermissionRequester.kt#L22-L134)
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewayDiscovery.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewayDiscovery.kt#L47-L522)
- [apps/android/app/src/main/java/ai/openclaw/app/chat/ChatController.kt](file://apps/android/app/src/main/java/ai/openclaw/app/chat/ChatController.kt#L21-L538)
- [apps/android/app/src/main/java/ai/openclaw/app/voice/MicCaptureManager.kt](file://apps/android/app/src/main/java/ai/openclaw/app/voice/MicCaptureManager.kt#L39-L574)
- [apps/android/app/src/main/java/ai/openclaw/app/node/CanvasController.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CanvasController.kt#L26-L273)
- [apps/android/app/src/main/java/ai/openclaw/app/node/CameraCaptureManager.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CameraCaptureManager.kt#L44-L420)

## 架构总览
应用采用“应用层 + 核心运行时 + 功能域模块”的分层设计。NodeRuntime 作为中枢，协调网关会话、节点事件、UI 渲染与设备能力调用。MainActivity 通过 MainViewModel 将运行时状态映射到 Compose UI；NodeForegroundService 则以前台服务形式维持连接与状态可见性。

```mermaid
classDiagram
class NodeApp {
+runtime : NodeRuntime
+onCreate()
}
class MainActivity {
+onCreate()
+onStart()
+onStop()
}
class MainViewModel {
+状态与命令代理至 NodeRuntime
}
class NodeRuntime {
+Gateways/连接管理
+Canvas/A2UI
+ChatController
+MicCaptureManager
+CameraCaptureManager
}
class NodeForegroundService {
+前台服务通知
+状态监听与更新
}
NodeApp --> NodeRuntime : "持有"
MainActivity --> MainViewModel : "使用"
MainViewModel --> NodeRuntime : "委托"
MainActivity --> NodeForegroundService : "启动"
```

图表来源
- [apps/android/app/src/main/java/ai/openclaw/app/NodeApp.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeApp.kt#L6-L26)
- [apps/android/app/src/main/java/ai/openclaw/app/MainActivity.kt](file://apps/android/app/src/main/java/ai/openclaw/app/MainActivity.kt#L18-L63)
- [apps/android/app/src/main/java/ai/openclaw/app/MainViewModel.kt](file://apps/android/app/src/main/java/ai/openclaw/app/MainViewModel.kt#L13-L202)
- [apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt#L44-L604)
- [apps/android/app/src/main/java/ai/openclaw/app/NodeForegroundService.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeForegroundService.kt#L20-L159)

## 详细组件分析

### 连接标签与网关发现
- 本地发现：使用 NsdManager 与 DNS-SD/Bonjour，解析 SRV/TXT 记录，提取网关主机、端口、TLS 状态与指纹等元信息。
- 广域发现：当环境变量指定广域域名时，通过自定义 Resolver 查询 PTR/SRV/TXT，合并结果并更新状态文本。
- 自动连接策略：优先使用上次信任的 TLS 指纹；若未配置或首次连接，则弹出信任提示；手动连接模式要求已保存的 TLS 指纹。
- 会话建立：同时建立“操作者会话”和“节点会话”，分别用于聊天与节点事件通道；连接成功后刷新品牌色与主会话键。

```mermaid
sequenceDiagram
participant UI as "UI/ViewModel"
participant RT as "NodeRuntime"
participant GW as "GatewayDiscovery"
participant GS as "GatewaySession"
UI->>RT : 请求连接(endpoint)
RT->>GW : 解析TLS参数/指纹
alt 首次TLS或指纹缺失
RT-->>UI : 显示信任提示(等待用户确认)
else 已有信任指纹
RT->>GS : 连接(操作者/节点)
GS-->>RT : 连接回调(成功/失败)
RT-->>UI : 更新状态/颜色/会话键
end
```

图表来源
- [apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt#L709-L744)
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewayDiscovery.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewayDiscovery.kt#L129-L167)

章节来源
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewayDiscovery.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewayDiscovery.kt#L47-L522)
- [apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt#L513-L587)

### 聊天界面
- 会话管理：支持加载、刷新、切换会话；根据主会话键同步聊天上下文；健康检查与事件轮询。
- 流式渲染：仅展示由当前用户发起的运行产生的增量文本；错误/中止/最终态触发历史刷新。
- 工具调用：记录挂起的工具调用，按时间序维护列表，支持清理与重试。
- 错误与超时：运行超时自动清理；序列号断层提示刷新；发送失败保留错误文本。

```mermaid
flowchart TD
Start(["发送消息"]) --> Validate["校验健康/参数"]
Validate --> Ok{"健康且有内容?"}
Ok -- 否 --> ShowErr["显示错误并返回"]
Ok -- 是 --> OptMsg["乐观插入用户消息"]
OptMsg --> Queue["加入待发送队列"]
Queue --> Send["调用 GatewaySession.request('chat.send')"]
Send --> RunId["解析/回填runId"]
RunId --> Listen["监听'chat'事件"]
Listen --> Delta{"state=delta?"}
Delta -- 是 --> Stream["更新流式文本"]
Delta -- 否 --> Final{"state=final/error/aborted?"}
Final -- 是 --> Refresh["刷新历史/清空挂起工具"]
Final -- 否 --> Listen
Stream --> Listen
Refresh --> End(["完成"])
```

图表来源
- [apps/android/app/src/main/java/ai/openclaw/app/chat/ChatController.kt](file://apps/android/app/src/main/java/ai/openclaw/app/chat/ChatController.kt#L112-L204)
- [apps/android/app/src/main/java/ai/openclaw/app/chat/ChatController.kt](file://apps/android/app/src/main/java/ai/openclaw/app/chat/ChatController.kt#L308-L397)

章节来源
- [apps/android/app/src/main/java/ai/openclaw/app/chat/ChatController.kt](file://apps/android/app/src/main/java/ai/openclaw/app/chat/ChatController.kt#L21-L538)

### 语音标签
- 识别与转写：基于 Android SpeechRecognizer，启用部分结果与最小会话时长；累积片段并在关闭麦克风时发送。
- 队列化发送：多段语音进入队列，串行发送并跟踪 pending runId；超时自动重试或等待网关恢复。
- 流式响应：接收聊天事件中的增量文本，实时更新对话视图；最终态触发 TTS 回放。
- 状态与输入电平：监听 RMS 电平绘制输入可视化；提供“静音/发送中/排队数”等状态文案。

```mermaid
sequenceDiagram
participant UI as "UI"
participant MIC as "MicCaptureManager"
participant RT as "NodeRuntime"
participant GW as "GatewaySession"
UI->>MIC : 切换麦克风状态
MIC->>MIC : 启动/停止识别
MIC->>GW : 发送'chat.send'(带idempotencyKey)
GW-->>MIC : 返回runId(或延迟)
MIC->>MIC : 记录pendingRunId/启动超时计时
GW-->>MIC : 'chat'事件(delta/final/error/aborted)
MIC->>UI : 更新流式文本/最终文本
MIC->>RT : 触发TTS播放(若启用)
```

图表来源
- [apps/android/app/src/main/java/ai/openclaw/app/voice/MicCaptureManager.kt](file://apps/android/app/src/main/java/ai/openclaw/app/voice/MicCaptureManager.kt#L102-L181)
- [apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt#L325-L353)

章节来源
- [apps/android/app/src/main/java/ai/openclaw/app/voice/MicCaptureManager.kt](file://apps/android/app/src/main/java/ai/openclaw/app/voice/MicCaptureManager.kt#L39-L574)
- [apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt#L325-L353)

### Canvas 表面
- 导航与重载：支持默认画布与自定义 URL；调试状态可注入标题/副标题；页面加载完成后应用调试信息。
- 截图与压缩：支持 PNG/JPEG 格式、质量与最大宽度裁剪；内部进行尺寸缩放与字节上限控制。
- 与 A2UI 交互：从 WebView 侧接收动作负载，格式化为 agent.request 并发送到节点会话；失败/成功状态回写到 WebView。

```mermaid
flowchart TD
Nav["navigate(url)"] --> SetURL["保存URL/更新State"]
SetURL --> Reload["reload()"]
Reload --> Load["WebView.loadUrl()"]
Load --> Debug["applyDebugStatus()"]
Eval["eval(js)"] --> JS["evaluateJavascript()"]
Snap["snapshot*()"] --> Cap["captureBitmap()"]
Cap --> Scale["按maxWidth缩放"]
Scale --> Compress["PNG/JPEG压缩"]
Compress --> Base64["编码为Base64"]
```

图表来源
- [apps/android/app/src/main/java/ai/openclaw/app/node/CanvasController.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CanvasController.kt#L67-L180)
- [apps/android/app/src/main/java/ai/openclaw/app/node/CanvasController.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CanvasController.kt#L145-L193)

章节来源
- [apps/android/app/src/main/java/ai/openclaw/app/node/CanvasController.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CanvasController.kt#L26-L273)
- [apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt#L770-L840)

### 相机/屏幕录制
- 设备与权限：解析可用摄像头列表；必要时请求相机/录音权限；支持外部/内置摄像头选择。
- 拍照：EXIF 方向读取与旋转；按最大宽度缩放；使用 JpegSizeLimiter 控制 5MB 上限；输出 JSON 负载。
- 录制：最低质量策略降低文件体积；预览管线激活以避免无有效数据；超时/失败清理临时文件；支持包含音频。
- 参数解析：面向 facing、quality、maxWidth、durationMs、deviceId、includeAudio 等参数。

```mermaid
flowchart TD
Start(["snap/clip"]) --> Perm["检查/请求权限"]
Perm --> Bind["绑定CameraProvider到生命周期"]
Bind --> Mode{"snap还是clip?"}
Mode -- snap --> Take["ImageCapture.takePicture()"]
Take --> EXIF["读取EXIF方向"]
EXIF --> Rotate["按EXIF旋转"]
Rotate --> Scale["按maxWidth缩放"]
Scale --> Limit["JpegSizeLimiter压缩"]
Limit --> JSON["生成JSON负载"]
Mode -- clip --> Recorder["Recorder+VideoCapture"]
Recorder --> Warm["预热1.5s"]
Warm --> Record["开始录制(durationMs)"]
Record --> Stop["停止录制/等待Finalize"]
Stop --> Clean["校验/删除临时文件"]
JSON --> End(["完成"])
Clean --> End
```

图表来源
- [apps/android/app/src/main/java/ai/openclaw/app/node/CameraCaptureManager.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CameraCaptureManager.kt#L97-L160)
- [apps/android/app/src/main/java/ai/openclaw/app/node/CameraCaptureManager.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CameraCaptureManager.kt#L163-L266)

章节来源
- [apps/android/app/src/main/java/ai/openclaw/app/node/CameraCaptureManager.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CameraCaptureManager.kt#L44-L420)

### 权限管理与后台服务
- 权限请求：统一通过 PermissionRequester 处理，支持理由说明与系统设置跳转；合并已授予状态。
- 后台服务：NodeForegroundService 以 FOREGROUND_SERVICE_TYPE_DATA_SYNC 运行，聚合运行时状态（连接、服务器名、麦克风状态）动态更新通知；支持一键断开。

章节来源
- [apps/android/app/src/main/java/ai/openclaw/app/PermissionRequester.kt](file://apps/android/app/src/main/java/ai/openclaw/app/PermissionRequester.kt#L22-L134)
- [apps/android/app/src/main/java/ai/openclaw/app/NodeForegroundService.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeForegroundService.kt#L20-L159)
- [apps/android/app/src/main/AndroidManifest.xml](file://apps/android/app/src/main/AndroidManifest.xml#L1-L77)

## 依赖关系分析
- 构建插件：Android Application、Android Test、Kotlin Compose、Kotlin Serialization、ktlint。
- 关键依赖链：
  - NodeApp → NodeRuntime：应用单例持有运行时
  - MainActivity → MainViewModel → NodeRuntime：UI 与运行时解耦
  - NodeRuntime → GatewayDiscovery/GatewaySession/ChatController/MicCaptureManager/CanvasController/CameraCaptureManager：统一编排
  - NodeForegroundService → NodeRuntime：状态订阅与通知更新

```mermaid
graph LR
BA["build.gradle.kts"] --> PLUG["插件: compose/serialization/ktlint"]
APP["NodeApp"] --> RT["NodeRuntime"]
MA["MainActivity"] --> VM["MainViewModel"]
VM --> RT
RT --> GW["GatewayDiscovery"]
RT --> CHAT["ChatController"]
RT --> MIC["MicCaptureManager"]
RT --> CAN["CanvasController"]
RT --> CAM["CameraCaptureManager"]
MA --> SVC["NodeForegroundService"]
```

图表来源
- [apps/android/build.gradle.kts](file://apps/android/build.gradle.kts#L1-L8)
- [apps/android/app/src/main/java/ai/openclaw/app/NodeApp.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeApp.kt#L6-L8)
- [apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt#L44-L604)

章节来源
- [apps/android/build.gradle.kts](file://apps/android/build.gradle.kts#L1-L8)
- [apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt#L44-L604)

## 性能考虑
- 语音识别：合理设置最小会话时长与静默阈值，减少误触发；队列化发送避免并发压力；超时重试与状态回退。
- Canvas 截图：按需缩放与质量控制，避免超过 5MB 限制；PNG 适合静态内容，JPEG 更适合照片。
- 相机录制：最低质量策略降低带宽与传输成本；预览管线确保编码器有帧数据；及时清理临时文件。
- 网络发现：本地与广域查询并行，但注意 DNS 超时与回退策略；合并结果去重与排序。
- 前台服务：低重要性通知，避免频繁更新；组合状态流按需收集，减少主线程负担。

## 故障排查指南
- 网关连接
  - TLS 指纹未信任：出现信任提示，确认指纹后方可连接。
  - 连接失败：检查主机/端口、网络可达性、防火墙与 VPN 状态。
  - 自动连接未触发：确认已保存上次发现的稳定 ID 与信任指纹。
- 语音
  - 无法启动识别：检查麦克风权限与语言设置；错误码对应权限不足或语言不支持时会禁用麦克风。
  - 发送超时：检查网关健康状态；队列中消息会在超时后提示重试。
- 聊天
  - 事件中断：收到 seqGap 提示，尝试刷新；工具调用挂起时检查节点能力。
  - 历史为空：确认会话键正确，必要时切换到主会话键。
- Canvas
  - 页面空白：检查 URL 是否为空或默认页；调试状态是否开启。
  - 截图异常：确认 WebView 已加载；检查最大宽度与质量参数。
- 相机
  - 无画面：确认预览管线已绑定；检查设备选择与权限。
  - 录制失败：关注 Finalize 错误码与文件大小；必要时降低时长或关闭音频。
- 权限
  - 权限被拒绝且不再询问：引导用户前往系统设置开启。

章节来源
- [apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt#L709-L744)
- [apps/android/app/src/main/java/ai/openclaw/app/voice/MicCaptureManager.kt](file://apps/android/app/src/main/java/ai/openclaw/app/voice/MicCaptureManager.kt#L505-L546)
- [apps/android/app/src/main/java/ai/openclaw/app/chat/ChatController.kt](file://apps/android/app/src/main/java/ai/openclaw/app/chat/ChatController.kt#L228-L249)
- [apps/android/app/src/main/java/ai/openclaw/app/node/CanvasController.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CanvasController.kt#L102-L143)
- [apps/android/app/src/main/java/ai/openclaw/app/node/CameraCaptureManager.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CameraCaptureManager.kt#L214-L266)
- [apps/android/app/src/main/java/ai/openclaw/app/PermissionRequester.kt](file://apps/android/app/src/main/java/ai/openclaw/app/PermissionRequester.kt#L100-L114)

## 结论
OpenClaw Android 节点应用通过 NodeRuntime 实现了对网关发现、聊天、语音、Canvas 与设备能力的统一编排，配合前台服务与权限管理，提供了稳定可靠的移动端体验。针对不同场景（本地/广域、有无 VPN、权限与存储），应用具备完善的容错与引导机制。后续可在性能与稳定性上进一步优化，例如更细粒度的状态流更新、更智能的自动重连策略与更丰富的调试指标。

## 附录
- 开发与构建
  - 使用 Kotlin DSL Gradle 配置，启用 Compose 与 Kotlin 序列化插件。
  - Debug 构建启用 StrictMode，便于早期发现问题。
- 部署与发布
  - AndroidManifest 声明所需权限与前台服务类型；通知渠道与 FileProvider 配置完善。
  - 建议结合仓库内 iOS/桌面平台的发布流程与签名实践，形成一致的发布规范。

章节来源
- [apps/android/build.gradle.kts](file://apps/android/build.gradle.kts#L1-L8)
- [apps/android/app/src/main/AndroidManifest.xml](file://apps/android/app/src/main/AndroidManifest.xml#L1-L77)
- [apps/android/app/src/main/java/ai/openclaw/app/NodeApp.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeApp.kt#L9-L24)