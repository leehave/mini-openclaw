# Android 应用

<cite>
**本文引用的文件**
- [apps/android/README.md](file://apps/android/README.md)
- [apps/android/build.gradle.kts](file://apps/android/build.gradle.kts)
- [apps/android/app/build.gradle.kts](file://apps/android/app/build.gradle.kts)
- [apps/android/app/src/main/AndroidManifest.xml](file://apps/android/app/src/main/AndroidManifest.xml)
- [apps/android/app/src/main/java/ai/openclaw/app/MainActivity.kt](file://apps/android/app/src/main/java/ai/openclaw/app/MainActivity.kt)
- [apps/android/app/src/main/java/ai/openclaw/app/MainViewModel.kt](file://apps/android/app/src/main/java/ai/openclaw/app/MainViewModel.kt)
- [apps/android/app/src/main/java/ai/openclaw/app/NodeApp.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeApp.kt)
- [apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt)
- [apps/android/app/src/main/java/ai/openclaw/app/PermissionRequester.kt](file://apps/android/app/src/main/java/ai/openclaw/app/PermissionRequester.kt)
- [apps/android/app/src/main/java/ai/openclaw/app/node/CameraCaptureManager.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CameraCaptureManager.kt)
- [apps/android/app/src/main/java/ai/openclaw/app/node/DeviceHandler.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/DeviceHandler.kt)
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt)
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
本文件面向 Android 应用开发者与集成者，系统化阐述 OpenClaw Android 客户端在设备控制、相机与屏幕录制、设备命令执行与权限管理方面的实现与使用方式。文档覆盖 Android 特有的权限体系（存储、媒体、设备管理）、后台服务限制、应用架构、组件生命周期与系统集成，并提供设备发现、蓝牙配对与网络通信机制说明，以及 Android 集成指南、权限配置与性能优化建议。

## 项目结构
Android 应用位于 apps/android 目录，采用 Gradle 多模块结构，核心模块为 app；测试与基准位于 benchmark、test 等目录。应用通过 Jetpack Compose 构建 UI，使用 OkHttp WebSocket 连接网关，结合 CameraX 实现相机与视频录制能力，并通过自研 NodeRuntime 统一调度各类节点命令与状态。

```mermaid
graph TB
subgraph "应用层"
MA["MainActivity<br/>生命周期与权限绑定"]
VM["MainViewModel<br/>状态与行为入口"]
RT["NodeRuntime<br/>运行时与会话调度"]
end
subgraph "节点处理层"
CAM["CameraCaptureManager<br/>拍照/录屏"]
DEVH["DeviceHandler<br/>设备信息/健康/权限"]
INV["InvokeDispatcher<br/>命令分发"]
A2UI["A2UIHandler<br/>Canvas/A2UI"]
end
subgraph "网关通信层"
GS["GatewaySession<br/>WebSocket/RPC"]
DISC["GatewayDiscovery<br/>发现/信任提示"]
end
subgraph "系统与权限"
PERM["PermissionRequester<br/>动态权限请求"]
SVC["NodeForegroundService<br/>前台服务"]
NLS["DeviceNotificationListenerService<br/>通知监听"]
end
MA --> VM
VM --> RT
RT --> CAM
RT --> DEVH
RT --> INV
RT --> A2UI
RT --> GS
RT --> DISC
MA --> PERM
MA --> SVC
MA --> NLS
```

图表来源
- [apps/android/app/src/main/java/ai/openclaw/app/MainActivity.kt](file://apps/android/app/src/main/java/ai/openclaw/app/MainActivity.kt#L18-L64)
- [apps/android/app/src/main/java/ai/openclaw/app/MainViewModel.kt](file://apps/android/app/src/main/java/ai/openclaw/app/MainViewModel.kt#L13-L203)
- [apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt#L44-L300)
- [apps/android/app/src/main/java/ai/openclaw/app/node/CameraCaptureManager.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CameraCaptureManager.kt#L44-L120)
- [apps/android/app/src/main/java/ai/openclaw/app/node/DeviceHandler.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/DeviceHandler.kt#L26-L120)
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt#L55-L135)

章节来源
- [apps/android/README.md](file://apps/android/README.md#L1-L229)
- [apps/android/app/build.gradle.kts](file://apps/android/app/build.gradle.kts#L1-L214)

## 核心组件
- MainActivity：负责应用启动、权限请求器绑定、前台服务启动时机、保持屏幕常亮等。
- MainViewModel：桥接 UI 与 NodeRuntime，暴露状态流与操作方法。
- NodeRuntime：统一运行时，管理网关会话、节点命令分发、Canvas/A2UI、语音、聊天、设备能力等。
- PermissionRequester：封装动态权限请求流程，支持理由对话与设置页引导。
- CameraCaptureManager：基于 CameraX 的拍照与录屏能力，支持参数化控制与权限校验。
- DeviceHandler：提供设备状态、信息、权限与健康度查询。
- GatewaySession：基于 OkHttp 的 WebSocket 会话，负责连接、RPC 请求、事件分发与重连。

章节来源
- [apps/android/app/src/main/java/ai/openclaw/app/MainActivity.kt](file://apps/android/app/src/main/java/ai/openclaw/app/MainActivity.kt#L18-L64)
- [apps/android/app/src/main/java/ai/openclaw/app/MainViewModel.kt](file://apps/android/app/src/main/java/ai/openclaw/app/MainViewModel.kt#L13-L203)
- [apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt#L44-L300)
- [apps/android/app/src/main/java/ai/openclaw/app/PermissionRequester.kt](file://apps/android/app/src/main/java/ai/openclaw/app/PermissionRequester.kt#L22-L134)
- [apps/android/app/src/main/java/ai/openclaw/app/node/CameraCaptureManager.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CameraCaptureManager.kt#L44-L120)
- [apps/android/app/src/main/java/ai/openclaw/app/node/DeviceHandler.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/DeviceHandler.kt#L26-L120)
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt#L55-L135)

## 架构总览
应用采用“运行时统一调度 + 节点处理器 + 网关会话”的分层架构。NodeRuntime 将 UI 层与底层系统能力解耦，通过 InvokeDispatcher 将命令路由到具体处理器（如 CameraHandler、LocationHandler、DeviceHandler 等），并通过 GatewaySession 与网关建立长连接，实现命令调用、事件推送与 Canvas/A2UI 交互。

```mermaid
sequenceDiagram
participant UI as "UI/MainActivity"
participant VM as "MainViewModel"
participant RT as "NodeRuntime"
participant GS as "GatewaySession"
participant DISP as "InvokeDispatcher"
participant H as "各处理器(如Camera/Device)"
UI->>VM : 用户操作/状态订阅
VM->>RT : 调用连接/断开/命令
RT->>GS : 建立/维护会话
RT->>DISP : 分发命令(command,params)
DISP->>H : 路由到对应处理器
H-->>DISP : 返回结果或错误
DISP-->>RT : 汇总结果
RT-->>GS : 发送 node.invoke.result 或 node.event
GS-->>UI : 推送事件/状态更新
```

图表来源
- [apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt#L138-L166)
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt#L523-L590)

## 详细组件分析

### 设备控制与命令执行
- 运行时调度：NodeRuntime 初始化多个处理器（相机、位置、设备、通知、系统、照片、联系人、日历、运动、短信、A2UI、调试等），并通过 InvokeDispatcher 将命令路由至对应处理器。
- 命令分发：InvokeDispatcher 在处理前检查前置条件（如前台状态、相机启用、位置模式、短信可用性、录音权限等），并根据处理器返回结果构造响应。
- 网关会话：GatewaySession 负责 WebSocket 连接、RPC 请求、事件分发与重连策略，支持 TLS 参数与指纹校验，确保首次连接的信任提示与后续自动连接的安全性。

```mermaid
classDiagram
class NodeRuntime {
+gateways
+discoveryStatusText
+isConnected
+nodeConnected
+statusText
+camera
+location
+sms
+canvas
+connect(endpoint)
+disconnect()
+refreshGatewayConnection()
}
class InvokeDispatcher {
+handleInvoke(command,params)
}
class GatewaySession {
+connect(endpoint,token,password,options,tls)
+request(method,params,timeout)
+sendNodeEvent(event,payload)
+reconnect()
+disconnect()
}
NodeRuntime --> InvokeDispatcher : "分发命令"
NodeRuntime --> GatewaySession : "会话管理"
```

图表来源
- [apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt#L138-L166)
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt#L107-L135)

章节来源
- [apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt#L65-L166)
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt#L55-L135)

### 相机与屏幕录制
- 权限与参数：支持 CAMERA、RECORD_AUDIO（可选）权限；参数包括 facing、quality、maxWidth、durationMs、deviceId、includeAudio 等。
- 拍照：使用 CameraX ImageCapture，读取 EXIF 方向并旋转/缩放，压缩至 5MB 以内，返回 base64 JPEG。
- 录屏：使用 VideoCapture + Recorder，最低质量以减小文件体积；需预热摄像头并提供空预览以激活编码器；支持带/不带音频录制。
- 错误处理：超时与失败场景删除临时文件、释放资源并抛出明确异常。

```mermaid
flowchart TD
Start(["开始 clip/snap"]) --> CheckPerm["检查相机/麦克风权限"]
CheckPerm --> |缺失| RequestPerm["弹窗请求权限"]
RequestPerm --> |拒绝| ThrowErr["抛出权限不足错误"]
RequestPerm --> |允许| BindCam["绑定生命周期与相机选择器"]
BindCam --> Mode{"操作类型"}
Mode --> |snap| TakePhoto["拍照并读取EXIF方向"]
TakePhoto --> Rotate["按EXIF旋转位图"]
Rotate --> Scale["按maxWidth缩放"]
Scale --> Limit["压缩至5MB内(base64上限)"]
Limit --> ReturnSnap["返回JPEG payload"]
Mode --> |clip| Record["准备录制(可含音频)"]
Record --> Warm["预热摄像头1.5秒"]
Warm --> StartRec["开始录制并等待定时结束"]
StartRec --> StopRec["停止录制并等待完成事件"]
StopRec --> Finalize{"是否成功完成"}
Finalize --> |否| Clean["删除临时文件并抛错"]
Finalize --> |是| ReturnClip["返回文件路径/时长/音频标记"]
```

图表来源
- [apps/android/app/src/main/java/ai/openclaw/app/node/CameraCaptureManager.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CameraCaptureManager.kt#L97-L266)

章节来源
- [apps/android/app/src/main/java/ai/openclaw/app/node/CameraCaptureManager.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CameraCaptureManager.kt#L73-L95)
- [apps/android/app/src/main/java/ai/openclaw/app/node/CameraCaptureManager.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CameraCaptureManager.kt#L162-L266)

### 设备命令与权限管理
- 设备状态/信息/健康：DeviceHandler 提供电池、存储、网络、内存、温度、压力等级等信息；权限状态汇总（相机、麦克风、位置、短信、通知监听、通知、相册、联系人、日历、运动等）。
- 权限请求：PermissionRequester 支持多权限批量请求、理由对话、被拒后引导至系统设置页。
- 后台限制：应用通过前台服务维持关键能力（数据同步、通知等），并在生命周期变化时调整行为（如前台切换时停止语音会话）。

```mermaid
classDiagram
class DeviceHandler {
+handleDeviceStatus(params)
+handleDeviceInfo(params)
+handleDevicePermissions(params)
+handleDeviceHealth(params)
}
class PermissionRequester {
+requestIfMissing(permissions,timeout)
-showRationaleDialog(permissions)
-showSettingsDialog(permissions)
}
class NodeRuntime {
+setForeground(value)
+setMicEnabled(value)
+setSpeakerEnabled(value)
}
DeviceHandler ..> GatewaySession : "返回JSON负载"
PermissionRequester --> MainActivity : "触发系统权限对话"
NodeRuntime --> PermissionRequester : "绑定相机/短信等权限"
```

图表来源
- [apps/android/app/src/main/java/ai/openclaw/app/node/DeviceHandler.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/DeviceHandler.kt#L26-L225)
- [apps/android/app/src/main/java/ai/openclaw/app/PermissionRequester.kt](file://apps/android/app/src/main/java/ai/openclaw/app/PermissionRequester.kt#L22-L134)
- [apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt#L606-L690)

章节来源
- [apps/android/app/src/main/java/ai/openclaw/app/node/DeviceHandler.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/DeviceHandler.kt#L130-L225)
- [apps/android/app/src/main/java/ai/openclaw/app/PermissionRequester.kt](file://apps/android/app/src/main/java/ai/openclaw/app/PermissionRequester.kt#L33-L85)
- [apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt#L606-L690)

### 网络通信与设备发现
- WebSocket 会话：GatewaySession 建立 wss/ws 连接，发送 connect 挑战、签名设备信息、接收 canvasHostUrl 与会话默认值；支持 TLS 参数与指纹校验。
- 自动连接与信任：NodeRuntime 在发现可信网关后自动连接，首次连接要求用户确认 TLS 指纹并持久化；手动连接模式要求已保存指纹。
- 事件与 RPC：支持 node.event 推送与 node.invoke.request 调用，InvokeDispatcher 将请求路由到对应处理器并回传结果。

```mermaid
sequenceDiagram
participant RT as "NodeRuntime"
participant GS as "GatewaySession"
participant GW as "网关"
RT->>GS : connect(endpoint, token/password, options, tls)
GS->>GW : 建立WebSocket
GW-->>GS : challenge(nonce)
GS->>GS : 构造connect参数(签名/权限/能力)
GS->>GW : 发送connect
GW-->>GS : 返回server/canvasHostUrl/sessionDefaults
GS-->>RT : onConnected回调
RT->>GS : sendNodeEvent / request
GS-->>RT : 事件/响应
```

图表来源
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt#L345-L378)
- [apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt#L709-L732)

章节来源
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt#L107-L135)
- [apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt#L524-L587)

### Android 权限体系与后台服务限制
- 权限清单：应用声明 INTERNET、NETWORK_STATE、FOREGROUND_SERVICE、POST_NOTIFICATIONS、NEARBY_WIFI_DEVICES、LOCATION、CAMERA、RECORD_AUDIO、SMS、READ_MEDIA_*、READ_CONTACTS、READ_CALENDAR、ACTIVITY_RECOGNITION 等。
- 动态权限：相机、录音、短信、通知监听等在运行时请求；PermissionRequester 提供理由对话与设置页引导。
- 后台限制：应用通过前台服务维持数据同步；前台切换时停止语音会话以节省资源；最小化对电池与性能的影响。

章节来源
- [apps/android/app/src/main/AndroidManifest.xml](file://apps/android/app/src/main/AndroidManifest.xml#L1-L77)
- [apps/android/app/src/main/java/ai/openclaw/app/PermissionRequester.kt](file://apps/android/app/src/main/java/ai/openclaw/app/PermissionRequester.kt#L33-L85)
- [apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt#L606-L690)

## 依赖关系分析
- 构建与工具链：根级 build.gradle.kts 引入 Android 插件、ktlint、Compose、Serialization 插件；app/build.gradle.kts 配置编译目标、签名、依赖与打包规则。
- 第三方库：OkHttp、Material3、CameraX、dnsjava、BCProv、Commonmark、Kotlinx Serialization、Kotlinx Coroutines、Kotest/Robolectric 测试框架等。
- 资源与图标：mipmap、values、xml 等资源目录用于主题、备份/数据提取规则、网络配置与文件提供者。

```mermaid
graph LR
A["根构建脚本"] --> B["应用模块构建脚本"]
B --> C["OkHttp/网络"]
B --> D["CameraX/相机"]
B --> E["Material3/Compose"]
B --> F["Kotlinx/序列化"]
B --> G["测试框架"]
```

图表来源
- [apps/android/build.gradle.kts](file://apps/android/build.gradle.kts#L1-L8)
- [apps/android/app/build.gradle.kts](file://apps/android/app/build.gradle.kts#L155-L209)

章节来源
- [apps/android/build.gradle.kts](file://apps/android/build.gradle.kts#L1-L8)
- [apps/android/app/build.gradle.kts](file://apps/android/app/build.gradle.kts#L155-L209)

## 性能考虑
- 启动路径精简：MainActivity 在首帧后才启动前台服务，降低冷启动时间。
- 拍摄与录制优化：拍照前旋转/缩放在主线程完成但耗时短；录屏使用最低质量与空预览激活编码器，缩短初始化时间。
- 资源压缩：JPEG 压缩限制在 5MB 内，避免传输与解析开销过大。
- 任务调度：使用 SupervisorJob 与 IO 线程池隔离网络与 I/O；状态流组合与去重减少 UI 重组。
- 打包与混淆：开启资源压缩与 ProGuard 规则，排除无关文件与元数据。

章节来源
- [apps/android/app/src/main/java/ai/openclaw/app/MainActivity.kt](file://apps/android/app/src/main/java/ai/openclaw/app/MainActivity.kt#L50-L51)
- [apps/android/app/src/main/java/ai/openclaw/app/node/CameraCaptureManager.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/CameraCaptureManager.kt#L129-L160)
- [apps/android/app/build.gradle.kts](file://apps/android/app/build.gradle.kts#L79-L85)

## 故障排查指南
- 首次连接信任提示：若出现“验证网关 TLS 指纹”，需在 NodeRuntime 中接受并保存指纹后重试连接。
- 权限相关错误：相机/录音/短信/通知监听等权限缺失会导致命令失败；通过 PermissionRequester 引导授权或跳转设置页。
- Canvas/A2UI 不可用：NodeOffline 或节点离线时会显示“节点离线”；确保应用处于前台且“Screen”标签页激活，必要时手动请求 Canvas 重载。
- 网络问题：GatewaySession 会在连接失败后指数退避重连；检查主机/端口/TLS 设置与防火墙策略。
- 录制失败：检查相机是否被占用、录制时长是否超时、文件写入权限与磁盘空间。

章节来源
- [apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeRuntime.kt#L714-L744)
- [apps/android/app/src/main/java/ai/openclaw/app/PermissionRequester.kt](file://apps/android/app/src/main/java/ai/openclaw/app/PermissionRequester.kt#L87-L114)
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt#L615-L621)

## 结论
该 Android 应用以 NodeRuntime 为核心，将相机、设备、通知、系统、短信、Canvas/A2UI 等能力统一纳入命令执行与状态管理框架，配合 GatewaySession 实现安全可靠的网关通信。通过完善的权限请求与前台服务策略，兼顾用户体验与后台稳定性；借助 CameraX 与 OkHttp 等成熟库，实现高质量的拍摄与网络交互。建议在集成时关注权限配置、Canvas 可达性与网络环境，并遵循性能优化与安全最佳实践。

## 附录
- 构建与运行：参考 apps/android/README.md 的构建、安装、测试与性能基准脚本说明。
- 权限清单与前台服务：参见 AndroidManifest.xml 中的权限声明与服务定义。
- 集成要点：确保首次连接完成 TLS 指纹校验、授予相机/录音/通知监听等关键权限、保持应用前台以获得 Canvas/A2UI 能力。

章节来源
- [apps/android/README.md](file://apps/android/README.md#L26-L229)
- [apps/android/app/src/main/AndroidManifest.xml](file://apps/android/app/src/main/AndroidManifest.xml#L1-L77)