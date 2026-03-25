# macOS 应用

<cite>
**本文引用的文件**
- [apps/macos/README.md](file://apps/macos/README.md)
- [apps/macos/Package.swift](file://apps/macos/Package.swift)
- [Swabble/Sources/swabble/main.swift](file://Swabble/Sources/swabble/main.swift)
- [Swabble/Sources/SwabbleCore/Speech/SpeechPipeline.swift](file://Swabble/Sources/SwabbleCore/Speech/SpeechPipeline.swift)
- [Swabble/Sources/SwabbleCore/Speech/BufferConverter.swift](file://Swabble/Sources/SwabbleCore/Speech/BufferConverter.swift)
- [Swabble/Sources/SwabbleCore/Support/TranscriptsStore.swift](file://Swabble/Sources/SwabbleCore/Support/TranscriptsStore.swift)
- [Swabble/Sources/SwabbleKit/WakeWordGate.swift](file://Swabble/Sources/SwabbleKit/WakeWordGate.swift)
- [Swabble/Sources/swabble/Commands/TranscribeCommand.swift](file://Swabble/Sources/swabble/Commands/TranscribeCommand.swift)
- [Swabble/Sources/swabble/Commands/ServiceCommands.swift](file://Swabble/Sources/swabble/Commands/ServiceCommands.swift)
- [Swabble/Sources/swabble/Commands/MicCommands.swift](file://Swabble/Sources/swabble/Commands/MicCommands.swift)
- [Swabble/Sources/swabble/Commands/StartStopCommands.swift](file://Swabble/Sources/swabble/Commands/StartStopCommands.swift)
- [Swabble/Sources/swabble/Commands/StatusCommand.swift](file://Swabble/Sources/swabble/Commands/StatusCommand.swift)
- [Swabble/Sources/swabble/Commands/SetupCommand.swift](file://Swabble/Sources/swabble/Commands/SetupCommand.swift)
- [Swabble/Sources/swabble/Commands/HealthCommand.swift](file://Swabble/Sources/swabble/Commands/HealthCommand.swift)
- [Swabble/Sources/swabble/Commands/DoctorCommand.swift](file://Swabble/Sources/swabble/Commands/DoctorCommand.swift)
- [Swabble/Sources/swabble/Commands/TailLogCommand.swift](file://Swabble/Sources/swabble/Commands/TailLogCommand.swift)
- [Swabble/Sources/swabble/CLI/CLIRegistry.swift](file://Swabble/Sources/swabble/CLI/CLIRegistry.swift)
- [scripts/restart-mac.sh](file://scripts/restart-mac.sh)
- [scripts/package-mac-app.sh](file://scripts/package-mac-app.sh)
- [scripts/codesign-mac-app.sh](file://scripts/codesign-mac-app.sh)
- [scripts/notarize-mac-artifact.sh](file://scripts/notarize-mac-artifact.sh)
- [scripts/create-dmg.sh](file://scripts/create-dmg.sh)
- [scripts/make_appcast.sh](file://scripts/make_appcast.sh)
- [appcast.xml](file://appcast.xml)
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
本文件面向 macOS 平台的 OpenClaw 应用，围绕菜单栏控制界面、语音唤醒、WebChat 聊天界面与系统集成进行深入说明。内容涵盖应用架构、权限管理（麦克风、摄像头、文件访问）、后台服务机制、打包与签名流程、App Store 分发准备、用户界面设计要点、快捷键配置建议以及主题与性能调优方法。为便于不同技术背景的读者理解，文档采用由浅入深的方式组织，并辅以图示帮助把握整体与局部。

## 项目结构
OpenClaw 的 macOS 应用位于 apps/macos 目录，采用 Swift Package Manager 组织多目标产物：菜单栏可执行程序、IPC 库、发现库、以及一个 CLI 工具。Swabble 作为语音唤醒与转写能力的核心模块被集成进来；同时通过 Sparkle 实现更新分发，Peekaboo 提供系统级自动化桥接能力。

```mermaid
graph TB
subgraph "macOS 应用包"
OC["OpenClaw 可执行程序"]
IPC["OpenClawIPC 库"]
DISC["OpenClawDiscovery 库"]
CLI["OpenClawMacCLI 可执行程序"]
end
subgraph "外部依赖"
SWABBLE["Swabble 核心与工具集"]
SPARKLE["Sparkle 更新框架"]
MBX["MenuBarExtraAccess 菜单栏扩展"]
SUBPROC["swift-subprocess 子进程"]
LOGGING["swift-log 日志"]
PEEK["Peekaboo 桥接"]
end
OC --> IPC
OC --> DISC
OC --> SWABBLE
OC --> SPARKLE
OC --> MBX
OC --> SUBPROC
OC --> LOGGING
OC --> PEEK
CLI --> DISC
CLI --> SWABBLE
```

图表来源
- [apps/macos/Package.swift](file://apps/macos/Package.swift#L26-L78)

章节来源
- [apps/macos/Package.swift](file://apps/macos/Package.swift#L1-L93)

## 核心组件
- 菜单栏控制界面：基于 MenuBarExtraAccess 构建，提供快速入口与状态指示，支持与主应用交互。
- 语音唤醒与转写：Swabble 提供唤醒词检测、音频缓冲转换、实时转写与会话存储。
- WebChat 聊天界面：通过 OpenClawChatUI 集成，提供网页聊天体验并与后端协议对接。
- 后台服务与 IPC：OpenClawIPC 提供跨进程通信能力，OpenClawDiscovery 负责设备/服务发现。
- 更新与分发：Sparkle 驱动自动更新，配合签名与公证流程实现安全分发。
- 系统集成：Peekaboo 桥接系统自动化能力，日志与子进程管理提升稳定性。

章节来源
- [apps/macos/Package.swift](file://apps/macos/Package.swift#L42-L67)
- [Swabble/Sources/swabble/main.swift](file://Swabble/Sources/swabble/main.swift#L1-L152)

## 架构总览
下图展示 macOS 应用从启动到功能运行的关键路径：菜单栏入口触发主逻辑，Swabble 处理语音输入，IPC 与协议层连接后端，Sparkle 负责更新，Peekaboo 提供系统级能力。

```mermaid
graph TB
MB["菜单栏入口<br/>MenuBarExtraAccess"] --> APP["OpenClaw 主程序"]
APP --> WAKE["Swabble 语音唤醒<br/>WakeWordGate"]
WAKE --> PIPE["音频管线<br/>SpeechPipeline"]
PIPE --> BUF["缓冲转换<br/>BufferConverter"]
BUF --> TR["转写与会话<br/>TranscriptsStore"]
APP --> IPC["OpenClawIPC"]
IPC --> PROTO["OpenClaw 协议层"]
APP --> UI["WebChat 界面<br/>OpenClawChatUI"]
APP --> SPK["Sparkle 更新"]
APP --> PEE["Peekaboo 桥接"]
APP --> LOG["日志与监控"]
```

图表来源
- [apps/macos/Package.swift](file://apps/macos/Package.swift#L42-L67)
- [Swabble/Sources/SwabbleKit/WakeWordGate.swift](file://Swabble/Sources/SwabbleKit/WakeWordGate.swift)
- [Swabble/Sources/SwabbleCore/Speech/SpeechPipeline.swift](file://Swabble/Sources/SwabbleCore/Speech/SpeechPipeline.swift)
- [Swabble/Sources/SwabbleCore/Speech/BufferConverter.swift](file://Swabble/Sources/SwabbleCore/Speech/BufferConverter.swift)
- [Swabble/Sources/SwabbleCore/Support/TranscriptsStore.swift](file://Swabble/Sources/SwabbleCore/Support/TranscriptsStore.swift)

## 详细组件分析

### 菜单栏控制界面
- 设计目标：在菜单栏提供最小化占用的控制入口，承载状态显示与常用操作。
- 关键点：使用 MenuBarExtraAccess 构建，结合主程序状态动态更新菜单项，避免阻塞主线程。
- 交互流程：点击菜单项触发主程序逻辑，如打开 WebChat、切换录音状态或查看健康状态。

```mermaid
sequenceDiagram
participant U as "用户"
participant MB as "菜单栏"
participant APP as "OpenClaw 主程序"
U->>MB : 点击菜单图标
MB->>APP : 触发菜单事件
APP->>APP : 更新状态/打开界面
APP-->>U : 展示结果/反馈
```

图表来源
- [apps/macos/Package.swift](file://apps/macos/Package.swift#L51-L56)

章节来源
- [apps/macos/Package.swift](file://apps/macos/Package.swift#L42-L67)

### 语音唤醒功能
- 唤醒词检测：SwabbleKit 的 WakeWordGate 提供轻量级唤醒词门控，降低误触发。
- 音频管线：SpeechPipeline 负责持续采集与预处理，BufferConverter 将音频缓冲标准化以便后续处理。
- 会话存储：TranscriptsStore 记录转写片段，支持回放与上下文构建。
- 命令行工具：CLI 提供 mic/list、mic/set、service/install 等命令，便于开发调试与自动化。

```mermaid
flowchart TD
Start(["开始监听"]) --> Detect["唤醒词检测"]
Detect --> |未触发| Wait["继续等待"]
Detect --> |触发| Pipeline["音频管线处理"]
Pipeline --> Convert["缓冲转换"]
Convert --> Transcribe["实时转写"]
Transcribe --> Store["会话存储"]
Store --> Notify["通知主程序"]
Wait --> Detect
Notify --> End(["结束一轮"])
```

图表来源
- [Swabble/Sources/SwabbleKit/WakeWordGate.swift](file://Swabble/Sources/SwabbleKit/WakeWordGate.swift)
- [Swabble/Sources/SwabbleCore/Speech/SpeechPipeline.swift](file://Swabble/Sources/SwabbleCore/Speech/SpeechPipeline.swift)
- [Swabble/Sources/SwabbleCore/Speech/BufferConverter.swift](file://Swabble/Sources/SwabbleCore/Speech/BufferConverter.swift)
- [Swabble/Sources/SwabbleCore/Support/TranscriptsStore.swift](file://Swabble/Sources/SwabbleCore/Support/TranscriptsStore.swift)

章节来源
- [Swabble/Sources/swabble/main.swift](file://Swabble/Sources/swabble/main.swift#L34-L101)
- [Swabble/Sources/swabble/Commands/TranscribeCommand.swift](file://Swabble/Sources/swabble/Commands/TranscribeCommand.swift)
- [Swabble/Sources/swabble/Commands/MicCommands.swift](file://Swabble/Sources/swabble/Commands/MicCommands.swift)
- [Swabble/Sources/swabble/Commands/ServiceCommands.swift](file://Swabble/Sources/swabble/Commands/ServiceCommands.swift)

### WebChat 聊天界面
- 集成方式：通过 OpenClawChatUI 提供网页聊天界面，与后端协议层对接实现消息收发。
- 控制流：主程序负责初始化 UI、建立连接、转发用户输入与系统事件，保持界面响应性。
- 适配策略：针对不同分辨率与主题模式进行布局与样式适配，确保一致的用户体验。

```mermaid
sequenceDiagram
participant U as "用户"
participant UI as "WebChat 界面"
participant IPC as "OpenClawIPC"
participant PROTO as "协议层"
U->>UI : 输入消息/发送
UI->>IPC : 发送消息请求
IPC->>PROTO : 转发至后端
PROTO-->>IPC : 返回响应
IPC-->>UI : 渲染消息/状态
UI-->>U : 展示结果
```

图表来源
- [apps/macos/Package.swift](file://apps/macos/Package.swift#L48-L50)

章节来源
- [apps/macos/Package.swift](file://apps/macos/Package.swift#L42-L67)

### 系统集成特性
- 自动化桥接：Peekaboo 桥接系统自动化能力，支持与系统服务交互。
- 日志与监控：swift-log 提供统一日志输出，便于问题定位与性能观测。
- 子进程管理：swift-subprocess 管理外部进程生命周期，保证稳定性与可控性。

```mermaid
graph TB
APP["OpenClaw 主程序"] --> PEE["Peekaboo 桥接"]
APP --> LOG["swift-log 日志"]
APP --> SUB["swift-subprocess 子进程"]
PEE --> SYS["系统服务/自动化"]
LOG --> MON["监控与诊断"]
SUB --> EXT["外部工具/服务"]
```

图表来源
- [apps/macos/Package.swift](file://apps/macos/Package.swift#L52-L56)

章节来源
- [apps/macos/Package.swift](file://apps/macos/Package.swift#L42-L67)

## 依赖关系分析
- 内部模块：OpenClaw 依赖 OpenClawIPC、OpenClawDiscovery、OpenClawChatUI、OpenClawProtocol 等内部产品。
- 外部模块：Swabble 提供语音相关能力；Sparkle 负责更新；MenuBarExtraAccess 提供菜单栏扩展；Peekaboo 提供系统桥接；swift-log 与 swift-subprocess 提供日志与子进程能力。
- 版本与平台：最低 macOS 版本要求在 Package 中声明，Swabble 对新版本 macOS 有明确可用性标注。

```mermaid
graph LR
OC["OpenClaw"] --> IPC["OpenClawIPC"]
OC --> DISC["OpenClawDiscovery"]
OC --> UI["OpenClawChatUI"]
OC --> PROTO["OpenClawProtocol"]
OC --> SWAB["Swabble"]
OC --> SPK["Sparkle"]
OC --> MBX["MenuBarExtraAccess"]
OC --> PEE["Peekaboo"]
OC --> LOG["swift-log"]
OC --> SUB["swift-subprocess"]
```

图表来源
- [apps/macos/Package.swift](file://apps/macos/Package.swift#L42-L67)

章节来源
- [apps/macos/Package.swift](file://apps/macos/Package.swift#L1-L93)

## 性能考虑
- 低延迟唤醒：WakeWordGate 与 SpeechPipeline 应尽量减少预处理开销，避免阻塞主线程。
- 缓冲与内存：BufferConverter 与 TranscriptsStore 需要合理设置缓冲大小与清理策略，防止内存膨胀。
- 线程模型：遵循 Swift 并发模型，避免在主线程执行耗时任务，使用后台队列处理音频与网络。
- I/O 优化：IPC 与协议层应批量处理消息，减少频繁的小数据包传输。
- 日志级别：生产环境降低日志级别，仅保留关键信息，避免磁盘与 CPU 开销。

## 故障排查指南
- 开发运行与签名
  - 快速开发：使用脚本一键重启应用，支持跳过签名以便快速迭代。
  - 强制签名：根据证书选择自动签名，若无可用证书可启用临时签名或指定签名标识。
  - 团队 ID 审核：签名后对 Mach-O 进行团队 ID 校验，不匹配则失败；可跳过校验用于特定场景。
  - 开发规避：Apple Development 证书可能导致库验证问题，可通过禁用库验证绕过（仅限开发）。
- 打包与分发
  - 打包：生成 .app 并自动签名，随后进行公证与 DMG 制作。
  - 更新：生成 appcast.xml 并维护 Sparkle 更新通道。
- 常见问题
  - TCC 权限：首次运行需授予麦克风/摄像头等权限；开发签名可能无法持久保存权限。
  - Sparkle 加载失败：检查团队 ID 匹配与库验证设置。
  - 唤醒词误触发：调整 WakeWordGate 阈值或优化音频前置处理。

章节来源
- [apps/macos/README.md](file://apps/macos/README.md#L1-L65)
- [scripts/restart-mac.sh](file://scripts/restart-mac.sh)
- [scripts/package-mac-app.sh](file://scripts/package-mac-app.sh)
- [scripts/codesign-mac-app.sh](file://scripts/codesign-mac-app.sh)
- [scripts/notarize-mac-artifact.sh](file://scripts/notarize-mac-artifact.sh)
- [scripts/create-dmg.sh](file://scripts/create-dmg.sh)
- [scripts/make_appcast.sh](file://scripts/make_appcast.sh)
- [appcast.xml](file://appcast.xml)

## 结论
OpenClaw 的 macOS 应用以模块化架构为核心，通过 MenuBarExtraAccess 提供轻量菜单栏入口，借助 Swabble 实现高效的语音唤醒与转写，结合 Sparkle 完成安全可靠的更新分发。内部 IPC 与协议层保障了与后端的稳定通信，Peekaboo 与日志/子进程管理增强了系统集成与运维能力。遵循本文的权限管理、打包签名与性能优化建议，可获得稳定、流畅且易于维护的用户体验。

## 附录

### 用户界面设计与快捷键配置
- 菜单栏图标与状态：保持简洁，使用明暗主题适配系统外观。
- WebChat 界面：提供清晰的消息列表、输入框与发送按钮；支持快捷键发送与撤销。
- 主题配置：支持浅色/深色主题切换，确保对比度与可读性。
- 键盘导航：为菜单项与按钮提供键盘可达性，避免鼠标依赖。

### 权限管理清单
- 麦克风：用于语音唤醒与转写；首次使用提示授权。
- 摄像头：用于视频通话/识别场景；按需授权并提供关闭选项。
- 文件访问：用于读取/写入配置、日志与缓存；限定最小必要范围。
- 网络访问：用于更新与后端通信；启用 HTTPS 与证书校验。

### 后台服务机制
- 服务安装与卸载：通过 CLI 命令完成服务注册与移除。
- 健康检查与日志：定期自检与日志轮转，便于问题定位。
- 状态同步：主程序与服务间通过 IPC 保持状态一致。

章节来源
- [Swabble/Sources/swabble/Commands/ServiceCommands.swift](file://Swabble/Sources/swabble/Commands/ServiceCommands.swift)
- [Swabble/Sources/swabble/Commands/HealthCommand.swift](file://Swabble/Sources/swabble/Commands/HealthCommand.swift)
- [Swabble/Sources/swabble/Commands/TailLogCommand.swift](file://Swabble/Sources/swabble/Commands/TailLogCommand.swift)

### 打包、签名与 App Store 分发
- 打包流程：生成 .app → 自动签名 → 公证 → 制作 DMG → 生成 appcast。
- 签名策略：优先使用 Developer ID Application；无证书时可启用临时签名或指定标识。
- 团队 ID 审核：确保所有嵌入二进制的团队 ID 一致；必要时可跳过校验。
- App Store 准备：满足审核要求的隐私政策、权限说明与最小权限原则。

章节来源
- [apps/macos/README.md](file://apps/macos/README.md#L17-L65)
- [scripts/package-mac-app.sh](file://scripts/package-mac-app.sh)
- [scripts/codesign-mac-app.sh](file://scripts/codesign-mac-app.sh)
- [scripts/notarize-mac-artifact.sh](file://scripts/notarize-mac-artifact.sh)
- [scripts/create-dmg.sh](file://scripts/create-dmg.sh)
- [scripts/make_appcast.sh](file://scripts/make_appcast.sh)
- [appcast.xml](file://appcast.xml)