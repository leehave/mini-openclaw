# Android 开发与部署

<cite>
**本文引用的文件**
- [apps/android/README.md](file://apps/android/README.md)
- [apps/android/build.gradle.kts](file://apps/android/build.gradle.kts)
- [apps/android/gradle.properties](file://apps/android/gradle.properties)
- [apps/android/settings.gradle.kts](file://apps/android/settings.gradle.kts)
- [apps/android/app/build.gradle.kts](file://apps/android/app/build.gradle.kts)
- [apps/android/app/proguard-rules.pro](file://apps/android/app/proguard-rules.pro)
- [apps/android/app/src/main/AndroidManifest.xml](file://apps/android/app/src/main/AndroidManifest.xml)
- [apps/android/app/src/main/java/ai/openclaw/app/MainActivity.kt](file://apps/android/app/src/main/java/ai/openclaw/app/MainActivity.kt)
- [apps/android/app/src/main/java/ai/openclaw/app/MainViewModel.kt](file://apps/android/app/src/main/java/ai/openclaw/app/MainViewModel.kt)
- [apps/android/app/src/main/java/ai/openclaw/app/NodeApp.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeApp.kt)
- [apps/android/app/src/main/java/ai/openclaw/app/NodeForegroundService.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeForegroundService.kt)
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt)
- [apps/android/style.md](file://apps/android/style.md)
</cite>

## 目录
1. [引言](#引言)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖关系分析](#依赖关系分析)
7. [性能考虑](#性能考虑)
8. [故障排查指南](#故障排查指南)
9. [结论](#结论)
10. [附录](#附录)

## 引言
本文件面向 Android 应用开发者与运维人员，系统性梳理 OpenClaw Android 应用的开发环境搭建、构建配置、签名与混淆、部署流程（调试安装、发布打包、性能基准）、以及开发调试方法（日志、断点、性能分析）。同时给出常见问题的定位思路与最佳实践建议，帮助团队高效迭代与稳定交付。

## 项目结构
Android 应用位于 apps/android 目录，采用 Gradle 多模块结构，包含应用模块 app 与性能基准模块 benchmark；顶层 settings.gradle.kts 声明了根工程名与子模块；构建脚本通过 Kotlin DSL 组织插件、仓库与依赖；应用清单定义权限与服务；核心业务逻辑集中在 app 模块的 Kotlin 源码中，并以 Jetpack Compose 构建 UI。

```mermaid
graph TB
root["根工程<br/>settings.gradle.kts"] --> app_mod["应用模块 :app<br/>app/build.gradle.kts"]
root --> bench_mod["基准模块 :benchmark<br/>benchmark/build.gradle.kts"]
app_mod --> manifest["AndroidManifest.xml"]
app_mod --> src_main["src/main/java/..."]
src_main --> main_act["MainActivity.kt"]
src_main --> main_vm["MainViewModel.kt"]
src_main --> node_app["NodeApp.kt"]
src_main --> fg_srv["NodeForegroundService.kt"]
src_main --> gw_sess["gateway/GatewaySession.kt"]
```

图表来源
- [apps/android/settings.gradle.kts](file://apps/android/settings.gradle.kts#L1-L20)
- [apps/android/app/build.gradle.kts](file://apps/android/app/build.gradle.kts#L1-L214)
- [apps/android/app/src/main/AndroidManifest.xml](file://apps/android/app/src/main/AndroidManifest.xml#L1-L77)
- [apps/android/app/src/main/java/ai/openclaw/app/MainActivity.kt](file://apps/android/app/src/main/java/ai/openclaw/app/MainActivity.kt#L1-L64)
- [apps/android/app/src/main/java/ai/openclaw/app/MainViewModel.kt](file://apps/android/app/src/main/java/ai/openclaw/app/MainViewModel.kt#L1-L203)
- [apps/android/app/src/main/java/ai/openclaw/app/NodeApp.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeApp.kt#L1-L27)
- [apps/android/app/src/main/java/ai/openclaw/app/NodeForegroundService.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeForegroundService.kt#L1-L159)
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt#L1-L761)

章节来源
- [apps/android/settings.gradle.kts](file://apps/android/settings.gradle.kts#L1-L20)
- [apps/android/app/build.gradle.kts](file://apps/android/app/build.gradle.kts#L1-L214)

## 核心组件
- 应用入口与生命周期：MainActivity 负责启动 Compose UI、初始化权限请求器、前台服务启动时机与屏幕常亮控制；MainViewModel 提供状态流与交互接口；NodeApp 在 Application 级别持有运行时并启用严格模式（调试）。
- 网关连接层：GatewaySession 封装 WebSocket 连接、认证握手、RPC 请求/响应、事件分发、Canvas 能力刷新与 TLS 参数处理。
- 前台服务：NodeForegroundService 展示连接状态通知，支持断开动作与动态更新。
- 清单与权限：AndroidManifest.xml 声明网络、位置、相机、麦克风、通知、短信、日历、联系人等权限及服务声明。
- 构建与混淆：app/build.gradle.kts 定义 SDK 版本、ABI 过滤、签名配置、混淆与资源排除；proguard-rules.pro 保留必要类与序列化注解。

章节来源
- [apps/android/app/src/main/java/ai/openclaw/app/MainActivity.kt](file://apps/android/app/src/main/java/ai/openclaw/app/MainActivity.kt#L1-L64)
- [apps/android/app/src/main/java/ai/openclaw/app/MainViewModel.kt](file://apps/android/app/src/main/java/ai/openclaw/app/MainViewModel.kt#L1-L203)
- [apps/android/app/src/main/java/ai/openclaw/app/NodeApp.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeApp.kt#L1-L27)
- [apps/android/app/src/main/java/ai/openclaw/app/NodeForegroundService.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeForegroundService.kt#L1-L159)
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt#L1-L761)
- [apps/android/app/src/main/AndroidManifest.xml](file://apps/android/app/src/main/AndroidManifest.xml#L1-L77)
- [apps/android/app/build.gradle.kts](file://apps/android/app/build.gradle.kts#L1-L214)
- [apps/android/app/proguard-rules.pro](file://apps/android/app/proguard-rules.pro#L1-L29)

## 架构总览
应用采用 MVVM + 协程的现代 Android 架构：MainActivity 作为入口，注入 MainViewModel；NodeApp 持有 NodeRuntime 并在 Application 生命周期内初始化；NodeForegroundService 以前台服务持续展示连接状态；GatewaySession 通过 OkHttp WebSocket 与网关通信，负责认证、事件与调用结果回传。

```mermaid
graph TB
act["MainActivity"] --> vm["MainViewModel"]
app["NodeApp(Application)"] --> rt["NodeRuntime(lazy)"]
vm --> rt
act --> srv["NodeForegroundService"]
srv --> rt
rt --> gw["GatewaySession"]
gw --> ws["OkHttp WebSocket"]
```

图表来源
- [apps/android/app/src/main/java/ai/openclaw/app/MainActivity.kt](file://apps/android/app/src/main/java/ai/openclaw/app/MainActivity.kt#L18-L52)
- [apps/android/app/src/main/java/ai/openclaw/app/MainViewModel.kt](file://apps/android/app/src/main/java/ai/openclaw/app/MainViewModel.kt#L13-L14)
- [apps/android/app/src/main/java/ai/openclaw/app/NodeApp.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeApp.kt#L6-L7)
- [apps/android/app/src/main/java/ai/openclaw/app/NodeForegroundService.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeForegroundService.kt#L31-L56)
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt#L55-L130)

## 详细组件分析

### 组件一：MainActivity 与 MainViewModel
- MainActivity 负责设置窗口装饰适配、初始化权限请求器、绑定相机与短信权限、根据生命周期控制屏幕常亮、渲染 RootScreen 并延后启动前台服务。
- MainViewModel 将 NodeRuntime 的状态流暴露给 UI，统一管理连接、Canvas、相机、短信、麦克风、聊天会话等状态与操作。

```mermaid
sequenceDiagram
participant A as "MainActivity"
participant VM as "MainViewModel"
participant RT as "NodeRuntime"
participant S as "NodeForegroundService"
A->>A : 初始化权限请求器/相机/短信
A->>VM : 获取状态流
A->>S : 启动前台服务(延后首帧)
VM->>RT : 访问/更新运行时状态
RT-->>VM : 状态流(StateFlow)
VM-->>A : UI 绑定状态
```

图表来源
- [apps/android/app/src/main/java/ai/openclaw/app/MainActivity.kt](file://apps/android/app/src/main/java/ai/openclaw/app/MainActivity.kt#L22-L51)
- [apps/android/app/src/main/java/ai/openclaw/app/MainViewModel.kt](file://apps/android/app/src/main/java/ai/openclaw/app/MainViewModel.kt#L16-L74)
- [apps/android/app/src/main/java/ai/openclaw/app/NodeForegroundService.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeForegroundService.kt#L146-L149)

章节来源
- [apps/android/app/src/main/java/ai/openclaw/app/MainActivity.kt](file://apps/android/app/src/main/java/ai/openclaw/app/MainActivity.kt#L1-L64)
- [apps/android/app/src/main/java/ai/openclaw/app/MainViewModel.kt](file://apps/android/app/src/main/java/ai/openclaw/app/MainViewModel.kt#L1-L203)

### 组件二：NodeForegroundService
- 在 onCreate 中创建通知通道并以“初始”通知启动前台服务；监听 NodeRuntime 的状态流，动态更新通知标题与文本；提供停止动作触发断开连接并自停。
- 使用 FOREGROUND_SERVICE_TYPE_DATA_SYNC 类型，确保后台数据同步场景下的稳定性。

```mermaid
flowchart TD
Start(["服务启动"]) --> Ensure["创建通知通道"]
Ensure --> Notify["启动前台服务(初始通知)"]
Notify --> Listen["订阅状态流(status/server/isConnected/mic)"]
Listen --> Update{"状态变化?"}
Update --> |是| Build["构建新通知"]
Build --> Foreground["更新通知"]
Update --> |否| Wait["等待下一次变更"]
Foreground --> Wait
Wait --> StopAction{"收到停止动作?"}
StopAction --> |是| Disconnect["断开连接并停止服务"]
StopAction --> |否| Listen
```

图表来源
- [apps/android/app/src/main/java/ai/openclaw/app/NodeForegroundService.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeForegroundService.kt#L25-L56)
- [apps/android/app/src/main/java/ai/openclaw/app/NodeForegroundService.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeForegroundService.kt#L59-L69)
- [apps/android/app/src/main/java/ai/openclaw/app/NodeForegroundService.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeForegroundService.kt#L131-L138)

章节来源
- [apps/android/app/src/main/java/ai/openclaw/app/NodeForegroundService.kt](file://apps/android/app/src/main/java/ai/openclaw/app/NodeForegroundService.kt#L1-L159)

### 组件三：GatewaySession（WebSocket 连接与 RPC）
- 支持自动重连与指数退避；握手阶段接收挑战 nonce 并完成 connect 请求；维护 pending RPC 映射，超时抛出异常；支持事件分发与 node.invoke 请求处理；提供 Canvas 能力刷新与 URL 规范化。
- TLS 参数可选，支持自定义 Socket 工厂与主机名校验；Ping 间隔与读写超时可配置。

```mermaid
sequenceDiagram
participant VM as "MainViewModel"
participant RT as "NodeRuntime"
participant GS as "GatewaySession"
participant WS as "OkHttp WebSocket"
VM->>GS : connect(endpoint, token, password, options, tls)
GS->>WS : 建立 WebSocket 连接
WS-->>GS : onOpen
GS->>GS : 等待挑战 nonce
GS->>WS : 发送 connect 请求
WS-->>GS : 返回连接成功/失败
alt 成功
GS-->>RT : 回调已连接(服务名/远端地址/主会话密钥)
WS-->>GS : 推送事件/调用请求
GS-->>WS : 发送调用结果
else 失败
GS-->>RT : 回调断开(错误信息)
GS->>GS : 指数退避重连
end
```

图表来源
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt#L107-L134)
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt#L241-L251)
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt#L345-L359)
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt#L600-L622)

章节来源
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt#L1-L761)

### 组件四：构建与签名、混淆与资源
- Gradle 插件与仓库：根级 build.gradle.kts 声明 Android 应用、测试、ktlint、Compose、Serialization 插件；settings.gradle.kts 配置仓库与模块包含。
- app/build.gradle.kts：
  - compileSdk/targetSdk/minSdk、版本号/名称、ABI 过滤、Compose、BuildConfig、Java 17 编译目标。
  - 签名：release 构建按环境变量解析 keystore 路径（支持 ~ 展开），缺失则报错。
  - 构建类型：release 启用混淆与资源收缩；debug 关闭混淆。
  - 依赖：Compose BOM、OkHttp、CameraX、Material、Kotlinx Serialization、安全库、CommonMark 等。
  - 打包：排除大量无关资源，减少包体。
  - 输出命名：按版本名与构建类型生成 APK 文件名。
  - ktlint：Android 风格校验，禁用部分警告，错误即停。
- proguard-rules.pro：保留应用类、BouncyCastle、CameraX、kotlinx.serialization 及其注解，OkHttp 与若干第三方库的告警抑制。

章节来源
- [apps/android/build.gradle.kts](file://apps/android/build.gradle.kts#L1-L8)
- [apps/android/settings.gradle.kts](file://apps/android/settings.gradle.kts#L1-L20)
- [apps/android/app/build.gradle.kts](file://apps/android/app/build.gradle.kts#L33-L125)
- [apps/android/app/build.gradle.kts](file://apps/android/app/build.gradle.kts#L127-L145)
- [apps/android/app/build.gradle.kts](file://apps/android/app/build.gradle.kts#L155-L209)
- [apps/android/app/proguard-rules.pro](file://apps/android/app/proguard-rules.pro#L1-L29)

### 组件五：清单与权限
- 权限覆盖：网络、网络状态、前台服务、通知、Wi-Fi 设备发现、位置、相机、录音、短信、媒体读取、联系人、日历、运动识别等。
- 服务与 Provider：前台 NodeForegroundService、通知监听服务、FileProvider。
- 主 Activity 导航与配置变更。

章节来源
- [apps/android/app/src/main/AndroidManifest.xml](file://apps/android/app/src/main/AndroidManifest.xml#L1-L77)

## 依赖关系分析
- 模块依赖：settings.gradle.kts 包含 :app 与 :benchmark；根级 build.gradle.kts 统一声明插件版本。
- 应用依赖：Compose BOM 统一版本；OkHttp 用于 WebSocket；CameraX 用于相机能力；Material 与 Compose Material3 用于 UI；kotlinx-serialization 用于 JSON；安全库与 BouncyCastle 用于加密；CommonMark 用于 Markdown 解析。
- 资源与打包：排除非必要资源，避免 META-INF 冲突；输出 APK 文件名包含版本与构建类型。

```mermaid
graph LR
app_bld["app/build.gradle.kts"] --> deps["依赖集合"]
deps --> bom["Compose BOM"]
deps --> okhttp["OkHttp"]
deps --> cam["CameraX"]
deps --> mat["Material/Compose"]
deps --> ser["kotlinx-serialization"]
deps --> sec["security-crypto/BouncyCastle"]
deps --> mark["CommonMark"]
app_bld --> pack["打包与资源排除"]
app_bld --> sign["签名配置(按需)"]
```

图表来源
- [apps/android/app/build.gradle.kts](file://apps/android/app/build.gradle.kts#L155-L209)
- [apps/android/app/build.gradle.kts](file://apps/android/app/build.gradle.kts#L98-L109)
- [apps/android/app/build.gradle.kts](file://apps/android/app/build.gradle.kts#L45-L54)

章节来源
- [apps/android/app/build.gradle.kts](file://apps/android/app/build.gradle.kts#L1-L214)

## 性能考虑
- 启动性能基准：
  - 宏基准：使用 :benchmark connectedDebugAndroidTest 生成报告目录。
  - 性能 CLI：perf-startup-benchmark.sh 输出冷启动中位数/最小值/最大值/Coefficient；perf-startup-hotspots.sh 提取 top DSO 与符号热点，便于深入分析。
- 启动路径优化：MainActivity 在首帧后才启动前台服务，降低启动路径负担。
- UI 与状态：Jetpack Compose + StateFlow，避免不必要的重组；前台服务仅在需要时更新通知。
- 依赖体积：ABI 过滤与 R8 全量模式配合，release 下启用 shrinkResources 与混淆，减小包体与提升安全性。

章节来源
- [apps/android/README.md](file://apps/android/README.md#L59-L92)
- [apps/android/app/build.gradle.kts](file://apps/android/app/build.gradle.kts#L68-L71)
- [apps/android/app/build.gradle.kts](file://apps/android/app/build.gradle.kts#L79-L85)

## 故障排查指南
- 签名与发布构建失败
  - 现象：执行 release 任务时报缺少签名属性。
  - 处理：在 ~/.gradle/gradle.properties 中补齐 OPENCLAW_ANDROID_STORE_FILE、STORE_PASSWORD、KEY_ALIAS、KEY_PASSWORD。
- USB 调试设备未授权
  - 现象：adb devices 显示 unauthorized。
  - 处理：重新连接设备并接受信任提示。
- USB-only 网关测试
  - 步骤：在终端 A 启动网关并在终端 B 执行 adb reverse tcp:18789 tcp:18789；应用 Connect→Manual 使用 127.0.0.1:18789/TLS 关闭进行连接。
- 集成能力测试前置条件
  - 必须：网关运行且可达；应用已配对并连接；应用保持前台；Screen 标签页保持激活；授予所需运行时权限；Canvas Host 可达且未禁用。
- 常见失败快速修复
  - pairing required：批准最新设备配对请求后重试。
  - A2UI host not reachable：确保 Canvas Host 运行并可达，保持在 Screen 标签页，允许自动刷新一次；仍失败则断开重连。
  - NODE_BACKGROUND_UNAVAILABLE(canvas 不可用)：保持应用前台并激活 Screen 标签页。

章节来源
- [apps/android/app/build.gradle.kts](file://apps/android/app/build.gradle.kts#L19-L31)
- [apps/android/README.md](file://apps/android/README.md#L93-L141)
- [apps/android/README.md](file://apps/android/README.md#L112-L133)
- [apps/android/README.md](file://apps/android/README.md#L175-L224)

## 结论
本项目采用现代化 Android 架构与 Gradle Kotlin DSL，结合 Compose UI、协程与 OkHttp WebSocket，实现与网关的稳定连接与能力调用。通过严格的构建配置（签名、混淆、资源排除）、完善的权限清单与前台服务通知机制，保障应用在真实设备上的可靠性与可维护性。配合内置的性能基准与调试脚本，能够持续优化启动与运行时表现。

## 附录

### 开发环境与工具链
- Android Studio：打开 apps/android 目录即可导入工程。
- Gradle：根级 gradle.properties 设置 JVM 参数与 AndroidX 开关；ktlint 校验与格式化。
- 语言与平台：Java 17、Kotlin JVM 17、compileSdk/targetSdk/minSdk 按需配置。

章节来源
- [apps/android/README.md](file://apps/android/README.md#L22-L56)
- [apps/android/gradle.properties](file://apps/android/gradle.properties#L1-L10)
- [apps/android/app/build.gradle.kts](file://apps/android/app/build.gradle.kts#L93-L96)

### 构建与安装命令
- 调试构建与安装：执行 :app:assembleDebug 与 :app:installDebug。
- 测试：执行 :app:testDebugUnitTest。
- 宏基准：执行 :benchmark:connectedDebugAndroidTest。
- 性能 CLI：perf-startup-benchmark.sh 与 perf-startup-hotspots.sh。

章节来源
- [apps/android/README.md](file://apps/android/README.md#L26-L92)

### 发布打包与签名
- release 构建：启用混淆与资源收缩；签名参数从环境变量读取，支持 ~ 展开路径。
- 输出文件名：包含版本名与构建类型，便于归档与对比。

章节来源
- [apps/android/app/build.gradle.kts](file://apps/android/app/build.gradle.kts#L16-L31)
- [apps/android/app/build.gradle.kts](file://apps/android/app/build.gradle.kts#L74-L86)
- [apps/android/app/build.gradle.kts](file://apps/android/app/build.gradle.kts#L127-L139)

### UI 风格与设计约束
- Jetpack Compose 风格：清晰的视觉层级、强调可读性、确定性流程、渐进披露高级控件。
- 设计令牌与排版：提供颜色、字体、间距与按钮规范；架构规则强调状态与副作用分离。

章节来源
- [apps/android/style.md](file://apps/android/style.md#L1-L114)