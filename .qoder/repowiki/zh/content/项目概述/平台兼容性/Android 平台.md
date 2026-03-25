# Android 平台

<cite>
**本文引用的文件**
- [apps/android/README.md](file://apps/android/README.md)
- [apps/android/build.gradle.kts](file://apps/android/build.gradle.kts)
- [apps/android/app/build.gradle.kts](file://apps/android/app/build.gradle.kts)
- [apps/android/settings.gradle.kts](file://apps/android/settings.gradle.kts)
- [apps/android/app/src/main/AndroidManifest.xml](file://apps/android/app/src/main/AndroidManifest.xml)
- [apps/android/app/src/main/res/xml/network_security_config.xml](file://apps/android/app/src/main/res/xml/network_security_config.xml)
- [apps/android/app/src/main/res/xml/file_paths.xml](file://apps/android/app/src/main/res/xml/file_paths.xml)
- [apps/android/app/src/main/java/ai/openclaw/app/NodeForegroundService.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeForegroundService.kt)
- [apps/android/app/src/main/java/ai/openclaw/app/MainActivity.kt](file://apps/android/app/src/main/java/ai/openclaw/app/MainActivity.kt)
- [apps/android/app/src/main/java/ai/openclaw/app/node/DeviceNotificationListenerService.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/DeviceNotificationListenerService.kt)
- [apps/android/app/src/main/java/ai/openclaw/app/node/DeviceHandler.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/DeviceHandler.kt)
- [apps/android/app/src/main/java/ai/openclaw/app/ui/SettingsSheet.kt](file://apps/android/app/src/main/java/ai/openclaw/app/ui/SettingsSheet.kt)
- [docs/platforms/android.md](file://docs/platforms/android.md)
</cite>

## 目录
1. [简介](#简介)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [组件详解](#组件详解)
6. [依赖关系分析](#依赖关系分析)
7. [性能与内存优化](#性能与内存优化)
8. [故障排查指南](#故障排查指南)
9. [结论](#结论)
10. [附录](#附录)

## 简介
本文件面向 Android 平台的兼容性与使用说明，覆盖版本支持范围、设备兼容性、系统要求、安装与配置流程、后台运行与电池优化、权限体系、通知系统与前台服务机制，并提供性能优化、内存管理与网络连接策略建议。同时说明与桌面端（网关）的数据同步与通信方式，以及与其他 Android 应用的集成能力。

## 项目结构
Android 应用位于 apps/android 目录，采用 Gradle 多模块结构，核心模块为 app；另有 benchmark 模块用于宏基准测试。应用通过 Jetpack Compose 构建 UI，使用 Kotlin 编写业务逻辑与服务组件。

```mermaid
graph TB
subgraph "Android 应用"
A["app 模块<br/>应用与服务实现"]
B["benchmark 模块<br/>性能基准测试"]
end
subgraph "构建与配置"
C["settings.gradle.kts<br/>模块声明"]
D["build.gradle.kts<br/>根级插件与版本"]
E["app/build.gradle.kts<br/>编译/打包/依赖"]
end
C --> A
C --> B
D --> E
E --> A
```

图表来源
- [apps/android/settings.gradle.kts](file://apps/android/settings.gradle.kts#L1-L20)
- [apps/android/build.gradle.kts](file://apps/android/build.gradle.kts#L1-L8)
- [apps/android/app/build.gradle.kts](file://apps/android/app/build.gradle.kts#L1-L214)

章节来源
- [apps/android/README.md](file://apps/android/README.md#L22-L56)
- [apps/android/settings.gradle.kts](file://apps/android/settings.gradle.kts#L1-L20)
- [apps/android/build.gradle.kts](file://apps/android/build.gradle.kts#L1-L8)
- [apps/android/app/build.gradle.kts](file://apps/android/app/build.gradle.kts#L33-L125)

## 核心组件
- 前台服务：维持网关连接与状态通知，确保在后台稳定运行并提示连接状态。
- 通知监听服务：订阅系统通知变化，支持查询、打开、清除与回复等动作。
- 设备信息与健康上报：采集电池、存储、内存、网络等状态，供节点命令调用时使用。
- 权限请求与设置页：统一管理相机、麦克风、位置、通知、媒体等权限。
- 连接与配对：通过 Bonjour/NSD 或手动模式连接网关，支持自动重连与安全凭据。

章节来源
- [apps/android/app/src/main/java/ai/openclaw/app/NodeForegroundService.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeForegroundService.kt#L20-L75)
- [apps/android/app/src/main/java/ai/openclaw/app/node/DeviceNotificationListenerService.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/DeviceNotificationListenerService.kt#L128-L149)
- [apps/android/app/src/main/java/ai/openclaw/app/node/DeviceHandler.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/DeviceHandler.kt#L48-L398)
- [apps/android/app/src/main/java/ai/openclaw/app/ui/SettingsSheet.kt](file://apps/android/app/src/main/java/ai/openclaw/app/ui/SettingsSheet.kt#L520-L902)

## 架构总览
Android 节点应用作为“客户端节点”，不托管网关，需与桌面端网关建立持久化 WebSocket 连接。应用通过前台服务保持连接活跃，通过通知监听服务与系统通知交互，通过设备信息与健康上报接口向网关暴露设备状态。

```mermaid
graph TB
subgraph "Android 节点"
UI["Jetpack Compose UI<br/>MainActivity/Settings"]
Perm["权限与设置<br/>SettingsSheet/PermissionRequester"]
NotiSvc["通知监听服务<br/>DeviceNotificationListenerService"]
FG["前台服务<br/>NodeForegroundService"]
Dev["设备信息/健康<br/>DeviceHandler"]
end
GW["桌面网关<br/>WebSocket 服务器"]
UI --> FG
Perm --> FG
NotiSvc --> GW
Dev --> GW
FG --> GW
```

图表来源
- [apps/android/app/src/main/java/ai/openclaw/app/NodeForegroundService.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeForegroundService.kt#L20-L75)
- [apps/android/app/src/main/java/ai/openclaw/app/node/DeviceNotificationListenerService.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/DeviceNotificationListenerService.kt#L128-L149)
- [apps/android/app/src/main/java/ai/openclaw/app/node/DeviceHandler.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/DeviceHandler.kt#L48-L398)
- [docs/platforms/android.md](file://docs/platforms/android.md#L24-L86)

## 组件详解

### 前台服务与连接保活
- 启动时机：应用启动后在首帧渲染后启动前台服务，避免冷启动阻塞。
- 通知更新：根据运行状态、连接状态、麦克风状态动态更新通知标题与文本。
- 类型声明：前台服务类型为数据同步，满足后台数据同步场景。
- 生命周期：服务常驻，连接由运行时管理（自动重连/手动断开）。

```mermaid
sequenceDiagram
participant Act as "MainActivity"
participant Svc as "NodeForegroundService"
participant RT as "NodeRuntime"
participant GW as "网关"
Act->>Svc : "启动前台服务"
Svc->>Svc : "创建通知渠道"
Svc->>RT : "订阅状态流"
RT-->>Svc : "状态/服务器/连接/Mic"
Svc->>Svc : "构建并更新通知"
Svc->>GW : "维持连接/保活"
```

图表来源
- [apps/android/app/src/main/java/ai/openclaw/app/MainActivity.kt](file://apps/android/app/src/main/java/ai/openclaw/app/MainActivity.kt#L50-L52)
- [apps/android/app/src/main/java/ai/openclaw/app/NodeForegroundService.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeForegroundService.kt#L25-L57)

章节来源
- [apps/android/app/src/main/java/ai/openclaw/app/NodeForegroundService.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeForegroundService.kt#L20-L75)
- [apps/android/app/src/main/java/ai/openclaw/app/MainActivity.kt](file://apps/android/app/src/main/java/ai/openclaw/app/MainActivity.kt#L50-L52)

### 通知监听与系统通知交互
- 访问检查：检测是否已授予通知监听访问权限。
- 快照与变更事件：维护最近通知快照，发布 posted/removed 变更事件。
- 动作执行：支持打开、清除、回复（带远程输入）等操作，严格校验可清除性与可用性。

```mermaid
sequenceDiagram
participant Sys as "系统通知"
participant Svc as "DeviceNotificationListenerService"
participant Sink as "节点事件通道"
Sys-->>Svc : "通知发布/移除"
Svc->>Svc : "写入/更新快照"
Svc->>Sink : "emit notifications.changed"
Sink-->>Svc : "执行动作请求"
Svc->>Sys : "打开/清除/回复"
```

图表来源
- [apps/android/app/src/main/java/ai/openclaw/app/node/DeviceNotificationListenerService.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/DeviceNotificationListenerService.kt#L128-L196)
- [apps/android/app/src/main/java/ai/openclaw/app/node/DeviceNotificationListenerService.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/DeviceNotificationListenerService.kt#L257-L272)

章节来源
- [apps/android/app/src/main/java/ai/openclaw/app/node/DeviceNotificationListenerService.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/DeviceNotificationListenerService.kt#L128-L378)

### 设备信息与健康上报
- 健康指标：电池状态、温度、电量比例、当前电流、内存总量/可用/使用、低内存标记、网络传输类型（WiFi/蜂窝/以太网/其他）。
- 权限状态：相机、麦克风、位置、通知、媒体读取、运动识别等权限状态。
- 上报接口：通过节点命令返回上述 JSON 结构，便于网关侧聚合与诊断。

```mermaid
flowchart TD
Start(["调用 device.health/device.status"]) --> ReadBattery["读取电池快照"]
ReadBattery --> Mem["读取内存信息"]
Mem --> Net["读取网络能力"]
Net --> Perm["汇总权限状态"]
Perm --> Build["构建健康/状态 JSON"]
Build --> End(["返回给网关"])
```

图表来源
- [apps/android/app/src/main/java/ai/openclaw/app/node/DeviceHandler.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/DeviceHandler.kt#L48-L398)

章节来源
- [apps/android/app/src/main/java/ai/openclaw/app/node/DeviceHandler.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/DeviceHandler.kt#L48-L398)

### 权限管理与设置页
- 通知权限：Android 13+ 需要 POST_NOTIFICATIONS；设置页提供一键跳转系统设置或触发权限请求。
- 通知监听：提供入口跳转到通知监听设置，便于启用通知读取能力。
- 其他权限：相机、录音、位置、日历、联系人、媒体读取、活动识别等，均在设置页展示状态与引导授权。

章节来源
- [apps/android/app/src/main/java/ai/openclaw/app/ui/SettingsSheet.kt](file://apps/android/app/src/main/java/ai/openclaw/app/ui/SettingsSheet.kt#L520-L902)
- [apps/android/app/src/main/AndroidManifest.xml](file://apps/android/app/src/main/AndroidManifest.xml#L1-L77)

### 连接与配对（与桌面网关）
- 发现方式：Bonjour/NSD（局域网）或 Wide-Area Bonjour（跨网络，如 Tailscale）。
- 手动连接：支持手动指定主机、端口、TLS、Token/密码。
- 自动重连：首次成功配对后，应用在启动时优先尝试上次发现的网关或手动端点。
- 节点命令：聊天历史、推送订阅、Canvas/A2UI 导航、相机拍照/录视频等（需前台运行与相应权限）。

章节来源
- [docs/platforms/android.md](file://docs/platforms/android.md#L24-L165)
- [apps/android/README.md](file://apps/android/README.md#L143-L163)

## 依赖关系分析
- 构建层：根级插件统一管理 Android Gradle 插件、Kotlin Compose 插件、ktlint 插件；app 模块定义编译目标、签名、依赖与打包规则。
- 运行时：Compose UI、OkHttp、CameraX、Material3、Kotlinx Serialization、Kotlinx Coroutines 等。
- 安全与网络：BouncyCastle、Commonmark、dnsjava（DNS-SD）、网络明文配置（开发/内网场景）。

```mermaid
graph LR
subgraph "构建与工具"
P1["Gradle 插件<br/>Android/Kotlin/ktlint/Compose"]
P2["Java 17 编译选项"]
end
subgraph "运行时库"
U1["Compose UI/Material3"]
U2["OkHttp/网络栈"]
U3["CameraX/扫码"]
U4["Material Components"]
U5["Kotlinx 序列化/协程"]
U6["BC/Markdown"]
U7["dnsjava/DNS-SD"]
end
P1 --> U1
P1 --> U2
P1 --> U3
P1 --> U4
P1 --> U5
P1 --> U6
P1 --> U7
P2 --> U1
```

图表来源
- [apps/android/build.gradle.kts](file://apps/android/build.gradle.kts#L1-L8)
- [apps/android/app/build.gradle.kts](file://apps/android/app/build.gradle.kts#L140-L209)

章节来源
- [apps/android/app/build.gradle.kts](file://apps/android/app/build.gradle.kts#L140-L209)

## 性能与内存优化
- 启动路径瘦身：应用在首帧后再启动前台服务，降低冷启动阻塞。
- 通知即时提示：前台服务使用即时行为，确保连接状态及时可见。
- 网络明文策略：针对可信内网/本地开发环境允许明文流量，减少握手开销。
- 依赖裁剪：Material Icons 使用按需引入与 R8 树摇，减小包体。
- 代码质量：开启 ktlint Android 规则与所有警告即错误，提升一致性与可维护性。

章节来源
- [apps/android/app/src/main/java/ai/openclaw/app/MainActivity.kt](file://apps/android/app/src/main/java/ai/openclaw/app/MainActivity.kt#L50-L52)
- [apps/android/app/src/main/java/ai/openclaw/app/NodeForegroundService.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeForegroundService.kt#L114-L123)
- [apps/android/app/src/main/res/xml/network_security_config.xml](file://apps/android/app/src/main/res/xml/network_security_config.xml#L1-L13)
- [apps/android/app/build.gradle.kts](file://apps/android/app/build.gradle.kts#L168-L170)
- [apps/android/app/build.gradle.kts](file://apps/android/app/build.gradle.kts#L147-L153)

## 故障排查指南
- 前台服务通知未显示
  - 确认通知权限（Android 13+）已授予。
  - 检查通知渠道是否创建且未被禁用。
- 通知监听不可用
  - 在设置页跳转至通知监听设置，确认已启用。
  - 若服务未连接，尝试请求重新绑定。
- 无法连接网关
  - 使用 Bonjour/NSD 发现失败时，切换到手动模式并填写主机/端口/TLS/凭据。
  - 跨网络场景使用 Wide-Area Bonjour（Tailscale Split DNS）。
- Canvas/A2UI 不可用
  - 确保应用处于前台且停留在“Screen”标签页，以便 WebView 附加。
  - 确认网关 Canvas 主机已启动并可达。
- 权限相关问题
  - 相机/录音/位置/媒体读取等权限缺失会导致对应命令失败。
  - 在设置页查看权限状态并按提示授权。

章节来源
- [apps/android/app/src/main/java/ai/openclaw/app/NodeForegroundService.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeForegroundService.kt#L79-L91)
- [apps/android/app/src/main/java/ai/openclaw/app/node/DeviceNotificationListenerService.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/DeviceNotificationListenerService.kt#L242-L256)
- [apps/android/app/src/main/java/ai/openclaw/app/ui/SettingsSheet.kt](file://apps/android/app/src/main/java/ai/openclaw/app/ui/SettingsSheet.kt#L879-L896)
- [apps/android/README.md](file://apps/android/README.md#L112-L164)
- [docs/platforms/android.md](file://docs/platforms/android.md#L121-L165)

## 结论
Android 节点应用通过前台服务与通知监听服务实现稳定的后台运行与系统交互，配合设备健康上报与权限管理，为桌面网关提供丰富的设备能力与状态反馈。建议在可信网络环境下使用明文通信以简化部署，在生产中结合安全策略与权限最小化原则进行配置。

## 附录

### 系统要求与兼容性
- 最低系统版本：Android 12（API 31），目标版本 Android 12（API 36）。
- 设备特性：摄像头、电话功能为可选硬件特性，不影响应用运行。
- 网络：支持 mDNS/NSD 发现与 Wide-Area Bonjour（通过 dnsjava 实现 DNS-SD）。

章节来源
- [apps/android/app/build.gradle.kts](file://apps/android/app/build.gradle.kts#L62-L72)
- [apps/android/app/src/main/AndroidManifest.xml](file://apps/android/app/src/main/AndroidManifest.xml#L25-L30)

### 权限清单与用途
- 网络与发现：INTERNET、ACCESS_NETWORK_STATE、NEARBY_WIFI_DEVICES、ACCESS_FINE_LOCATION、ACCESS_COARSE_LOCATION。
- 前台服务与通知：FOREGROUND_SERVICE、FOREGROUND_SERVICE_DATA_SYNC、POST_NOTIFICATIONS。
- 摄像与录音：CAMERA、RECORD_AUDIO。
- 媒体与存储：READ_MEDIA_IMAGES、READ_MEDIA_VISUAL_USER_SELECTED、READ_EXTERNAL_STORAGE（<= Android 12）。
- 系统交互：SEND_SMS、BIND_NOTIFICATION_LISTENER_SERVICE、ACTIVITY_RECOGNITION、READ_CONTACTS、WRITE_CONTACTS、READ_CALENDAR、WRITE_CALENDAR。

章节来源
- [apps/android/app/src/main/AndroidManifest.xml](file://apps/android/app/src/main/AndroidManifest.xml#L1-L31)

### 安装与运行
- 开发构建与安装：使用 Gradle 任务生成 Debug 包并安装，或通过脚本一键安装/运行。
- 真机调试：启用开发者选项与 USB 调试，使用 ADB 设备列表验证设备授权。
- 性能基准：提供宏基准与热点分析脚本，支持冷启动测量与符号热点提取。

章节来源
- [apps/android/README.md](file://apps/android/README.md#L26-L141)

### 与桌面应用的数据同步与通信
- 通信协议：WebSocket（默认端口 18789），支持明文（可信内网/本地开发）。
- 数据面：Canvas/A2UI 通过网关 HTTP 服务提供，支持热重载与文件变更注入。
- 控制面：节点命令集合（聊天、通知、相机、日历、联系人、运动等），由网关侧统一调度。

章节来源
- [docs/platforms/android.md](file://docs/platforms/android.md#L24-L165)
- [apps/android/app/src/main/res/xml/network_security_config.xml](file://apps/android/app/src/main/res/xml/network_security_config.xml#L1-L13)