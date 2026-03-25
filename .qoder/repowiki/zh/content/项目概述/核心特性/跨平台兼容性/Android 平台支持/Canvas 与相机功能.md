# Canvas 与相机功能

<cite>
**本文引用的文件**
- [server.ts](file://src/canvas-host/server.ts)
- [a2ui.ts](file://src/canvas-host/a2ui.ts)
- [bootstrap.js](file://apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js)
- [CameraHandler.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CameraHandler.kt)
- [CameraCaptureManager.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CameraCaptureManager.kt)
- [InvokeDispatcher.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/InvokeDispatcher.kt)
- [camera.md](file://docs/zh-CN/nodes/camera.md)
- [CanvasCommands.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasCommands.swift)
- [CanvasA2UICommands.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UICommands.swift)
- [proxy-files.ts](file://src/browser/proxy-files.ts)
- [nodes-camera.ts](file://src/cli/nodes-camera.ts)
- [README.md（Android）](file://apps/android/README.md)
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
本文件面向 Android 节点，系统化阐述 Canvas 功能与相机能力的实现与使用，涵盖以下主题：
- Canvas 网关主机（Canvas Host）与 A2UI 集成、HTML/CSS/JS 内容渲染与实时重载机制
- 相机功能：拍照（camera.snap）、录像（camera.clip）命令的参数与行为
- A2UI 主机集成与 push/reset 操作
- Canvas 命令详解：canvas.eval、canvas.snapshot、canvas.navigate 等
- Android 平台的权限管理、存储访问与媒体文件处理

## 项目结构
围绕 Android Canvas 与相机功能的关键目录与文件如下：
- Canvas Host 服务端与 A2UI 注入逻辑：src/canvas-host/server.ts、src/canvas-host/a2ui.ts
- A2UI 前端宿主（Web 组件）：apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js
- Android 端命令分发与调用：apps/android/app/src/main/java/ai/openclaw/app/node/InvokeDispatcher.kt
- Android 相机处理器与捕获管理：apps/android/app/src/main/java/ai/openclaw/app/node/CameraHandler.kt、apps/android/app/src/main/java/ai/openclaw/app/node/CameraCaptureManager.kt
- 命令定义（跨平台）：apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasCommands.swift、apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UICommands.swift
- 文档与规范：docs/zh-CN/nodes/camera.md
- 浏览器代理文件持久化与路径替换：src/browser/proxy-files.ts
- CLI 对相机输出的解析与临时文件写入：src/cli/nodes-camera.ts
- Android 运行指引与环境要求：apps/android/README.md

```mermaid
graph TB
subgraph "Canvas HostNode 侧"
CHS["CanvasHost 服务器<br/>server.ts"]
A2U["A2UI 注入与静态资源<br/>a2ui.ts"]
end
subgraph "A2UI 前端Web 组件"
BOOT["A2UI 宿主组件<br/>bootstrap.js"]
end
subgraph "Android 节点"
INV["命令分发器<br/>InvokeDispatcher.kt"]
CAMH["相机处理器<br/>CameraHandler.kt"]
CAMM["相机捕获管理<br/>CameraCaptureManager.kt"]
end
CHS --> A2U
A2U --> BOOT
INV --> CHS
INV --> CAMH
CAMH --> CAMM
```

图表来源
- [server.ts](file://src/canvas-host/server.ts#L399-L479)
- [a2ui.ts](file://src/canvas-host/a2ui.ts#L142-L210)
- [bootstrap.js](file://apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js#L214-L550)
- [InvokeDispatcher.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/InvokeDispatcher.kt#L41-L169)
- [CameraHandler.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CameraHandler.kt#L22-L176)
- [CameraCaptureManager.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CameraCaptureManager.kt#L44-L420)

章节来源
- [server.ts](file://src/canvas-host/server.ts#L1-L479)
- [a2ui.ts](file://src/canvas-host/a2ui.ts#L1-L210)
- [bootstrap.js](file://apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js#L1-L550)
- [InvokeDispatcher.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/InvokeDispatcher.kt#L1-L275)
- [CameraHandler.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CameraHandler.kt#L1-L176)
- [CameraCaptureManager.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CameraCaptureManager.kt#L1-L420)

## 核心组件
- Canvas Host 服务器：提供静态资源服务、WebSocket 实时重载、A2UI 资源路由与注入。
- A2UI 宿主组件：在浏览器环境中承载 A2UI 渲染器，负责接收消息、派发用户动作、桥接原生层。
- Android 命令分发器：统一调度 canvas.* 与 canvas.a2ui.*、camera.* 命令，并进行前台状态与可用性检查。
- 相机处理器与捕获管理：封装 Android 相机组件调用、权限校验、拍照与录视频频流程、结果编码与载荷限制。
- 命令定义：跨平台一致的命令枚举与参数结构，确保客户端与服务端契约清晰。

章节来源
- [server.ts](file://src/canvas-host/server.ts#L205-L397)
- [a2ui.ts](file://src/canvas-host/a2ui.ts#L81-L210)
- [bootstrap.js](file://apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js#L214-L550)
- [InvokeDispatcher.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/InvokeDispatcher.kt#L41-L169)
- [CameraHandler.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CameraHandler.kt#L22-L176)
- [CameraCaptureManager.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CameraCaptureManager.kt#L44-L420)
- [CanvasCommands.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasCommands.swift#L1-L10)
- [CanvasA2UICommands.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UICommands.swift#L1-L27)

## 架构总览
下图展示了从 Gateway 到 Android 节点再到 Canvas Host 的完整链路，以及 A2UI 的消息流转与实时重载机制。

```mermaid
sequenceDiagram
participant GW as "Gateway"
participant AND as "Android 节点"
participant INV as "命令分发器"
participant CH as "Canvas Host 服务器"
participant A2 as "A2UI 宿主组件"
participant CAM as "相机处理器/捕获管理"
GW->>AND : "node.invoke(canvas.*) / camera.*"
AND->>INV : "路由到对应命令"
alt Canvas 命令
INV->>CH : "navigate/eval/snapshot"
CH-->>INV : "响应HTML/JS/截图"
else A2UI 命令
INV->>CH : "canvas.a2ui.push/reset"
CH-->>INV : "注入/重置完成"
INV->>A2 : "applyMessages/reset"
A2-->>INV : "状态更新"
else 相机命令
INV->>CAM : "snap/clip"
CAM-->>INV : "base64/文件/元数据"
end
INV-->>GW : "InvokeResult"
```

图表来源
- [server.ts](file://src/canvas-host/server.ts#L405-L479)
- [a2ui.ts](file://src/canvas-host/a2ui.ts#L142-L210)
- [bootstrap.js](file://apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js#L393-L504)
- [InvokeDispatcher.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/InvokeDispatcher.kt#L41-L169)
- [CameraHandler.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CameraHandler.kt#L58-L154)

## 详细组件分析

### Canvas Host 与实时重载
- 静态资源服务：支持基础路径裁剪、文件解析、MIME 推断、HEAD/GET 方法处理。
- WebSocket 实时重载：监听文件变更，通过 WebSocket 广播“reload”，浏览器自动刷新。
- A2UI 资源路由：在特定路径下提供 A2UI 静态资源，并注入用户动作桥接脚本。
- Live Reload 注入：向 HTML 注入脚本，建立 WebSocket 连接并在收到“reload”时刷新页面。

```mermaid
flowchart TD
Start(["请求进入"]) --> PathMatch{"是否命中 A2UI 路径?"}
PathMatch --> |是| ServeA2UI["读取 A2UI 资源并注入脚本"]
PathMatch --> |否| Resolve["解析基础路径与文件"]
Resolve --> Found{"文件存在?"}
Found --> |否| NotFound["返回 404"]
Found --> |是| Mime["推断 MIME 类型"]
Mime --> Html{"是否为 HTML?"}
Html --> |是| Inject["注入实时重载脚本"]
Html --> |否| Direct["直接返回二进制内容"]
Inject --> End(["结束"])
Direct --> End
NotFound --> End
```

图表来源
- [server.ts](file://src/canvas-host/server.ts#L301-L397)
- [a2ui.ts](file://src/canvas-host/a2ui.ts#L142-L210)

章节来源
- [server.ts](file://src/canvas-host/server.ts#L205-L397)
- [a2ui.ts](file://src/canvas-host/a2ui.ts#L81-L210)

### A2UI 主机集成与 push/reset
- A2UI 宿主组件：在浏览器中注册全局 openclawA2UI API，负责接收消息、渲染表面、派发用户动作。
- 用户动作桥接：在 iOS 使用 WebKit 消息通道，在 Android 使用全局接口 postMessage，统一封装发送逻辑。
- push/reset 流程：push 接收消息数组，调用宿主 applyMessages；reset 清空状态并同步 UI。

```mermaid
sequenceDiagram
participant WEB as "Web 页面"
participant A2UI as "A2UI 宿主组件"
participant BR as "原生桥接"
WEB->>A2UI : "applyMessages([...]) 或 reset()"
A2UI->>A2UI : "渲染表面/清空状态"
A2UI->>BR : "postMessage({userAction})"
BR-->>WEB : "openclaw : a2ui-action-status"
```

图表来源
- [bootstrap.js](file://apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js#L393-L504)
- [a2ui.ts](file://src/canvas-host/a2ui.ts#L81-L140)

章节来源
- [bootstrap.js](file://apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js#L214-L550)
- [a2ui.ts](file://src/canvas-host/a2ui.ts#L81-L140)

### Android Canvas 命令实现
- 命令注册与前台要求：Canvas 命令均需前台运行，否则返回 NODE_BACKGROUND_UNAVAILABLE。
- 命令分发：present/hide/navigate/eval/snapshot 由 InvokeDispatcher 调用 CanvasController。
- eval/snapshot 结果：eval 返回结果字符串，snapshot 返回 base64 字符串与格式信息。

```mermaid
flowchart TD
Req["Gateway 调用 canvas.*"] --> CheckFG{"前台运行?"}
CheckFG --> |否| ErrBG["返回 NODE_BACKGROUND_UNAVAILABLE"]
CheckFG --> |是| Dispatch["InvokeDispatcher 分发"]
Dispatch --> Navigate["navigate/eval/snapshot"]
Navigate --> Ok["返回 InvokeResult.ok(...)"]
ErrBG --> End(["结束"])
Ok --> End
```

图表来源
- [InvokeDispatcher.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/InvokeDispatcher.kt#L41-L169)

章节来源
- [InvokeDispatcher.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/InvokeDispatcher.kt#L41-L169)
- [CanvasCommands.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasCommands.swift#L1-L10)

### Android 相机功能实现
- 权限管理：拍照与录像需要 CAMERA；录音时需要 RECORD_AUDIO。未授权时抛出相应错误。
- 设备列表：列出可用摄像头设备（含 ID、位置、类型），用于指定设备。
- 拍照（camera.snap）：按参数生成 JPEG，进行 EXIF 方向旋转与尺寸缩放，压缩至 5MB 以内 base64。
- 录像（camera.clip）：选择最低质量以减小文件体积，绑定预览与录制管线，延时停止并等待最终事件，超时或失败则清理临时文件并报错。
- 载荷保护：超过最大载荷限制时返回 PAYLOAD_TOO_LARGE。

```mermaid
sequenceDiagram
participant GW as "Gateway"
participant AND as "Android 节点"
participant HD as "CameraHandler"
participant CM as "CameraCaptureManager"
GW->>AND : "node.invoke(camera.clip)"
AND->>HD : "handleClip(params)"
HD->>CM : "clip(params)"
CM->>CM : "权限校验/选择相机/绑定生命周期"
CM->>CM : "录制并等待 Finalize 事件"
CM-->>HD : "FilePayload(file, durationMs, hasAudio)"
HD->>HD : "校验载荷大小"
HD-->>GW : "InvokeResult.ok({format, base64, durationMs, hasAudio})"
```

图表来源
- [CameraHandler.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CameraHandler.kt#L96-L154)
- [CameraCaptureManager.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CameraCaptureManager.kt#L162-L266)

章节来源
- [CameraHandler.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CameraHandler.kt#L22-L176)
- [CameraCaptureManager.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CameraCaptureManager.kt#L65-L161)
- [CameraCaptureManager.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CameraCaptureManager.kt#L162-L266)
- [camera.md](file://docs/zh-CN/nodes/camera.md#L34-L82)

### Canvas 命令参数与行为
- canvas.navigate：接收 URL，切换当前页面。
- canvas.eval：执行 JavaScript，返回结果字符串。
- canvas.snapshot：按格式（png/jpg）与质量/宽度限制生成截图 base64。
- canvas.a2ui.push/reset：推送消息数组或重置渲染状态。

章节来源
- [InvokeDispatcher.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/InvokeDispatcher.kt#L56-L121)
- [CanvasCommands.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasCommands.swift#L1-L10)
- [CanvasA2UICommands.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UICommands.swift#L1-L27)

## 依赖关系分析
- Android 命令分发器依赖 Canvas 控制器与相机处理器，分别处理 Canvas 与相机相关命令。
- Canvas Host 服务器依赖 A2UI 注入模块，提供静态资源与实时重载。
- A2UI 宿主组件依赖前端渲染库与主题上下文，负责消息处理与动作桥接。
- 相机捕获管理依赖 CameraX 生命周期与权限请求器，负责具体硬件交互。

```mermaid
graph LR
INV["InvokeDispatcher.kt"] --> CAN["CanvasController"]
INV --> CAMH["CameraHandler.kt"]
CAMH --> CAMM["CameraCaptureManager.kt"]
CHS["server.ts"] --> A2U["a2ui.ts"]
A2U --> BOOT["bootstrap.js"]
```

图表来源
- [InvokeDispatcher.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/InvokeDispatcher.kt#L16-L40)
- [server.ts](file://src/canvas-host/server.ts#L1-L40)
- [a2ui.ts](file://src/canvas-host/a2ui.ts#L1-L20)
- [bootstrap.js](file://apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js#L1-L10)

章节来源
- [InvokeDispatcher.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/InvokeDispatcher.kt#L1-L275)
- [server.ts](file://src/canvas-host/server.ts#L1-L479)
- [a2ui.ts](file://src/canvas-host/a2ui.ts#L1-L210)
- [bootstrap.js](file://apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js#L1-L550)

## 性能考量
- Canvas Host 实时重载：在开发模式下启用，通过文件写入完成阈值与轮询策略平衡稳定性与延迟。
- 相机录视频：采用最低质量以降低文件体积，减少 WebSocket 传输压力；同时设置最大录制时长上限，避免超大载荷。
- 拍照压缩：对 base64 载荷进行上限控制，确保不超过 5MB，提升网关传输稳定性。
- 生命周期绑定：相机捕获前先绑定预览与录制管线，保证编码器获得有效数据，减少失败重试成本。

章节来源
- [server.ts](file://src/canvas-host/server.ts#L222-L285)
- [CameraCaptureManager.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CameraCaptureManager.kt#L179-L184)
- [CameraCaptureManager.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CameraCaptureManager.kt#L129-L155)

## 故障排查指南
- Canvas 不可用（NODE_BACKGROUND_UNAVAILABLE）：确认应用处于前台且 Canvas WebView 已激活。
- A2UI 主机未配置/不可达：检查网关是否正确通告 Canvas Host 地址，必要时触发能力刷新。
- 相机权限缺失：在设置中授予 CAMERA（拍照/录像）与 RECORD_AUDIO（含音频时）权限。
- 录像载荷过大（PAYLOAD_TOO_LARGE）：缩短录制时长或关闭音频，确保 base64 字节不超过上限。
- 录制超时/失败：查看日志定位 Finalize 事件异常，确认相机管线绑定与生命周期状态。

章节来源
- [InvokeDispatcher.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/InvokeDispatcher.kt#L202-L273)
- [CameraHandler.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CameraHandler.kt#L124-L154)
- [README.md（Android）](file://apps/android/README.md#L179-L207)

## 结论
本方案在 Android 节点上实现了稳定的 Canvas Host 与 A2UI 集成，配合严格的前台要求与权限管理，保障了 Canvas 与相机命令在真实设备上的可用性与安全性。通过实时重载与最小化载荷策略，兼顾开发体验与传输效率；通过明确的错误码与日志记录，便于问题定位与修复。

## 附录
- Android 运行前置条件与测试步骤参见 Android 仓库自述文件中的“Pre-req checklist”与“Run”部分。
- CLI 对相机输出的解析与临时文件写入逻辑，可用于本地调试与自动化脚本辅助。

章节来源
- [README.md（Android）](file://apps/android/README.md#L179-L207)
- [nodes-camera.ts](file://src/cli/nodes-camera.ts#L47-L100)
- [proxy-files.ts](file://src/browser/proxy-files.ts#L9-L40)