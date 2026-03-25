# macOS 平台

<cite>
**本文引用的文件**
- [apps/macos/README.md](file://apps/macos/README.md)
- [apps/macos/Package.swift](file://apps/macos/Package.swift)
- [apps/macos/Sources/OpenClaw/Resources/Info.plist](file://apps/macos/Sources/OpenClaw/Resources/Info.plist)
- [docs/platforms/macos.md](file://docs/platforms/macos.md)
- [docs/platforms/mac/bundled-gateway.md](file://docs/platforms/mac/bundled-gateway.md)
- [docs/platforms/mac/permissions.md](file://docs/platforms/mac/permissions.md)
- [docs/platforms/mac/canvas.md](file://docs/platforms/mac/canvas.md)
- [apps/macos/Sources/OpenClaw/PermissionManager.swift](file://apps/macos/Sources/OpenClaw/PermissionManager.swift)
- [apps/macos/Sources/OpenClaw/NotifyOverlay.swift](file://apps/macos/Sources/OpenClaw/NotifyOverlay.swift)
- [apps/macos/Sources/OpenClaw/MenuBar.swift](file://apps/macos/Sources/OpenClaw/MenuBar.swift)
- [apps/macos/Sources/OpenClaw/InstancesSettings.swift](file://apps/macos/Sources/OpenClaw/InstancesSettings.swift)
- [apps/macos/Sources/OpenClaw/PlatformLabelFormatter.swift](file://apps/macos/Sources/OpenClaw/PlatformLabelFormatter.swift)
- [apps/macos/Sources/OpenClaw/NodesMenu.swift](file://apps/macos/Sources/OpenClaw/NodesMenu.swift)
- [apps/macos/Sources/OpenClaw/RuntimeLocator.swift](file://apps/macos/Sources/OpenClaw/RuntimeLocator.swift)
- [apps/macos/Sources/OpenClaw/NodeMode/MacNodeScreenCommands.swift](file://apps/macos/Sources/OpenClaw/NodeMode/MacNodeScreenCommands.swift)
- [apps/macos/Sources/OpenClaw/OpenClawConfigFile.swift](file://apps/macos/Sources/OpenClaw/OpenClawConfigFile.swift)
- [apps/macos/Sources/OpenClaw/MenuSessionsInjector.swift](file://apps/macos/Sources/OpenClaw/MenuSessionsInjector.swift)
- [docs/platforms/mac/child-process.md](file://docs/platforms/mac/child-process.md)
- [src/infra/exec-safe-bin-policy-profiles.ts](file://src/infra/exec-safe-bin-policy-profiles.ts)
- [docs/nodes/index.md](file://docs/nodes/index.md)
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
本文件面向 macOS 平台，提供 OpenClaw macOS 应用（菜单栏 + 网关代理）的完整兼容性说明与使用指南。内容涵盖系统版本支持范围、硬件与权限要求、安装与配置流程、菜单栏应用功能与设置、沙箱与安全策略、最佳实践与性能优化、常见问题排查，以及与 iOS 节点的协同与数据同步机制。

## 项目结构
OpenClaw 的 macOS 应用位于 apps/macos，采用 Swift Package Manager 构建，目标平台为 macOS 15 或以上。应用以菜单栏常驻形式运行，负责：
- 权限管理与提示（通知、辅助功能、屏幕录制、麦克风、语音识别、自动化/AppleScript、相机、位置）
- 网关生命周期管理（LaunchAgent 管理、本地/远程模式、SSH 隧道）
- 暴露 macOS 原生能力作为节点（Canvas、Camera、Screen、System）
- 提供本地节点宿主服务（远程模式下通过 WebSocket 与网关通信）

```mermaid
graph TB
subgraph "macOS 应用"
MB["菜单栏入口<br/>MenuBar"]
PM["权限管理<br/>PermissionManager"]
NO["通知覆盖层<br/>NotifyOverlay"]
CFG["配置文件解析<br/>OpenClawConfigFile"]
RT["运行时定位器<br/>RuntimeLocator"]
NODE["节点命令<br/>MacNodeScreenCommands"]
end
subgraph "系统与服务"
LA["LaunchAgent<br/>ai.openclaw.gateway"]
GW["Gateway 网关"]
SSH["SSH 隧道"]
CAN["Canvas 面板"]
end
MB --> PM
MB --> NO
MB --> CFG
MB --> RT
MB --> NODE
MB --> LA
LA --> GW
MB --> SSH
MB --> CAN
```

**图表来源**
- [apps/macos/Package.swift](file://apps/macos/Package.swift#L8-L10)
- [apps/macos/Sources/OpenClaw/MenuBar.swift](file://apps/macos/Sources/OpenClaw/MenuBar.swift#L41-L66)
- [apps/macos/Sources/OpenClaw/PermissionManager.swift](file://apps/macos/Sources/OpenClaw/PermissionManager.swift#L33-L120)
- [apps/macos/Sources/OpenClaw/NotifyOverlay.swift](file://apps/macos/Sources/OpenClaw/NotifyOverlay.swift#L1-L88)
- [apps/macos/Sources/OpenClaw/OpenClawConfigFile.swift](file://apps/macos/Sources/OpenClaw/OpenClawConfigFile.swift#L244-L279)
- [apps/macos/Sources/OpenClaw/RuntimeLocator.swift](file://apps/macos/Sources/OpenClaw/RuntimeLocator.swift#L113-L135)
- [apps/macos/Sources/OpenClaw/NodeMode/MacNodeScreenCommands.swift](file://apps/macos/Sources/OpenClaw/NodeMode/MacNodeScreenCommands.swift#L1-L13)
- [docs/platforms/mac/bundled-gateway.md](file://docs/platforms/mac/bundled-gateway.md#L10-L16)

**章节来源**
- [apps/macos/Package.swift](file://apps/macos/Package.swift#L8-L10)
- [apps/macos/Sources/OpenClaw/MenuBar.swift](file://apps/macos/Sources/OpenClaw/MenuBar.swift#L41-L66)
- [docs/platforms/macos.md](file://docs/platforms/macos.md#L9-L34)

## 核心组件
- 菜单栏入口与状态：显示图标、动画、悬浮提示、会话注入与鼠标交互处理。
- 权限管理：统一调用系统权限 API，按需弹窗授权或引导至系统设置。
- 通知覆盖层：在不进入通知中心的前提下展示轻量“气泡”通知。
- 配置文件解析：支持 JSON/JSON5 解析，并写入元信息；兼容旧版字段。
- 运行时定位：通过 PATH 查找可执行文件并查询版本，用于兼容性校验。
- 节点命令：定义 macOS 节点特有的命令（如屏幕录制）参数模型。
- Canvas 面板：基于 WKWebView 的可视化工作区，支持自定义 URL Scheme 访问与 A2UI 推送。
- 网关连接：本地/远程模式切换、SSH 隧道复用、会话注入与主机标签。

**章节来源**
- [apps/macos/Sources/OpenClaw/MenuBar.swift](file://apps/macos/Sources/OpenClaw/MenuBar.swift#L41-L66)
- [apps/macos/Sources/OpenClaw/PermissionManager.swift](file://apps/macos/Sources/OpenClaw/PermissionManager.swift#L33-L120)
- [apps/macos/Sources/OpenClaw/NotifyOverlay.swift](file://apps/macos/Sources/OpenClaw/NotifyOverlay.swift#L1-L88)
- [apps/macos/Sources/OpenClaw/OpenClawConfigFile.swift](file://apps/macos/Sources/OpenClaw/OpenClawConfigFile.swift#L244-L279)
- [apps/macos/Sources/OpenClaw/RuntimeLocator.swift](file://apps/macos/Sources/OpenClaw/RuntimeLocator.swift#L113-L135)
- [apps/macos/Sources/OpenClaw/NodeMode/MacNodeScreenCommands.swift](file://apps/macos/Sources/OpenClaw/NodeMode/MacNodeScreenCommands.swift#L1-L13)
- [docs/platforms/mac/canvas.md](file://docs/platforms/mac/canvas.md#L10-L43)
- [apps/macos/Sources/OpenClaw/MenuSessionsInjector.swift](file://apps/macos/Sources/OpenClaw/MenuSessionsInjector.swift#L521-L550)

## 架构总览
macOS 应用通过菜单栏常驻，承担以下职责：
- 在本地模式下管理 LaunchAgent 启动的 Gateway；在远程模式下通过 SSH 隧道连接远端 Gateway。
- 将自身作为节点暴露能力（Canvas、Camera、Screen、System），并通过 IPC（Unix Socket + Token + HMAC + TTL）执行受控系统命令。
- 统一处理权限提示与持久化，确保 TCC 授权稳定。

```mermaid
sequenceDiagram
participant 用户 as "用户"
participant 菜单 as "菜单栏应用"
participant 权限 as "权限管理"
participant 网关 as "Gateway"
participant 本地 as "本地节点宿主"
participant 远端 as "远端 Gateway"
用户->>菜单 : 打开应用/点击菜单项
菜单->>权限 : 检查并请求必要权限
权限-->>菜单 : 返回授权状态
菜单->>网关 : 本地模式则管理 LaunchAgent/连接
菜单->>远端 : 远程模式则建立 SSH 隧道
菜单->>本地 : 启动/停止本地节点宿主服务
本地-->>网关 : 通过 WS 作为节点上报状态
远端-->>菜单 : 通过隧道 WS 通信
```

**图表来源**
- [docs/platforms/macos.md](file://docs/platforms/macos.md#L26-L34)
- [docs/platforms/mac/bundled-gateway.md](file://docs/platforms/mac/bundled-gateway.md#L27-L49)
- [apps/macos/Sources/OpenClaw/PermissionManager.swift](file://apps/macos/Sources/OpenClaw/PermissionManager.swift#L33-L120)

**章节来源**
- [docs/platforms/macos.md](file://docs/platforms/macos.md#L15-L74)
- [docs/platforms/mac/bundled-gateway.md](file://docs/platforms/mac/bundled-gateway.md#L10-L49)

## 详细组件分析

### 系统版本与硬件兼容性
- 最低系统版本：macOS 15（Info.plist 中 LSMinimumSystemVersion 指定）。
- 包管理器声明平台版本：Package.swift 指定 .macOS(.v15)。
- 硬件兼容性：遵循 macOS 通用硬件要求；Canvas 使用 WKWebView，需启用相关系统组件。

**章节来源**
- [apps/macos/Sources/OpenClaw/Resources/Info.plist](file://apps/macos/Sources/OpenClaw/Resources/Info.plist#L34-L35)
- [apps/macos/Package.swift](file://apps/macos/Package.swift#L8-L10)

### 安装与配置
- 安装 CLI（本地模式必需）：全局安装 openclaw CLI（Node 22+），应用内“安装 CLI”按钮亦可触发相同流程。
- LaunchAgent 管理：本地模式由应用或 CLI 安装/更新 LaunchAgent；退出应用不会停止 Gateway（由 launchd 保持）。
- 配置文件：支持 JSON/JSON5，写入元信息（版本、时间戳），兼容旧字段。
- 状态目录：建议放置于本地非云同步路径（如 ~/.openclaw），避免 iCloud 导致的锁争用与延迟。

**章节来源**
- [docs/platforms/mac/bundled-gateway.md](file://docs/platforms/mac/bundled-gateway.md#L17-L26)
- [docs/platforms/macos.md](file://docs/platforms/macos.md#L146-L164)
- [apps/macos/Sources/OpenClaw/OpenClawConfigFile.swift](file://apps/macos/Sources/OpenClaw/OpenClawConfigFile.swift#L244-L279)

### 菜单栏应用与设置
- 菜单栏入口：显示图标状态、动画与悬浮提示；菜单项支持会话注入与外观调整。
- 设置页：平台图标映射（macOS 对应 laptopcomputer 等）、平台名称美化（macOS 版本号缩略）。
- 节点信息：版本解析与标签生成（core/ui 版本），兼容历史字段。

**章节来源**
- [apps/macos/Sources/OpenClaw/MenuBar.swift](file://apps/macos/Sources/OpenClaw/MenuBar.swift#L41-L66)
- [apps/macos/Sources/OpenClaw/InstancesSettings.swift](file://apps/macos/Sources/OpenClaw/InstancesSettings.swift#L270-L290)
- [apps/macos/Sources/OpenClaw/PlatformLabelFormatter.swift](file://apps/macos/Sources/OpenClaw/PlatformLabelFormatter.swift#L1-L31)
- [apps/macos/Sources/OpenClaw/NodesMenu.swift](file://apps/macos/Sources/OpenClaw/NodesMenu.swift#L94-L129)

### 权限与安全
- 必要权限：通知、辅助功能、屏幕录制、麦克风、语音识别、自动化/AppleScript、相机、位置。
- 权限持久化：签名、固定路径、固定 Bundle Identifier 是稳定权限的关键；若变更任一要素，系统可能隐藏或清除提示。
- 权限恢复：退出应用、从系统设置移除条目、同一路径重新授权；必要时使用 tccutil 清理；部分权限需重启后才出现。
- 文件夹访问：桌面/文稿/下载等目录的读取/枚举可能被阻塞，需授予执行上下文（终端/iTerm、LaunchAgent、SSH）的访问权限。

**章节来源**
- [apps/macos/Sources/OpenClaw/Resources/Info.plist](file://apps/macos/Sources/OpenClaw/Resources/Info.plist#L44-L61)
- [apps/macos/Sources/OpenClaw/PermissionManager.swift](file://apps/macos/Sources/OpenClaw/PermissionManager.swift#L33-L120)
- [docs/platforms/mac/permissions.md](file://docs/platforms/mac/permissions.md#L10-L51)

### 网络与连接模式
- 本地模式：优先连接现有 Gateway，否则通过 LaunchAgent 启动；退出应用不影响 Gateway。
- 远程模式：通过 SSH 隧道将远端 Gateway 端口映射到本地，保持稳定本地端口；控制平面（健康检查、聊天、配置）走隧道。
- 会话注入：根据连接模式动态注入 host 信息（直接传输或 SSH 目标）。

**章节来源**
- [docs/platforms/macos.md](file://docs/platforms/macos.md#L26-L34)
- [docs/platforms/mac/bundled-gateway.md](file://docs/platforms/mac/bundled-gateway.md#L27-L49)
- [apps/macos/Sources/OpenClaw/MenuSessionsInjector.swift](file://apps/macos/Sources/OpenClaw/MenuSessionsInjector.swift#L521-L550)

### macOS 特有功能与节点能力
- Canvas：本地文件通过自定义 Scheme 访问；支持 A2UI v0.8 推送；可禁用。
- Camera：提供拍照/录视频片段能力。
- Screen：提供屏幕录制能力（参数模型定义）。
- System：system.run 在应用 UI/TCC 上下文中执行，受 Exec approvals 控制。

**章节来源**
- [docs/platforms/mac/canvas.md](file://docs/platforms/mac/canvas.md#L10-L43)
- [apps/macos/Sources/OpenClaw/NodeMode/MacNodeScreenCommands.swift](file://apps/macos/Sources/OpenClaw/NodeMode/MacNodeScreenCommands.swift#L1-L13)
- [docs/platforms/macos.md](file://docs/platforms/macos.md#L50-L65)

### Exec 审批与安全策略
- Exec approvals 存储于本地 JSON，包含默认策略、代理级策略与允许清单。
- system.run 环境变量过滤与合并策略，Shell 包装器的受限白名单。
- 允许“总是”决策时对常见包装器进行安全解包，避免误记录。

**章节来源**
- [docs/platforms/macos.md](file://docs/platforms/macos.md#L75-L111)

### 深链接与自动化
- 注册 openclaw:// URL Scheme，支持从 Canvas 或外部触发 agent 请求。
- 参数包括消息、会话键、思考模式、投递目标、超时与密钥（无密钥时需确认）。

**章节来源**
- [docs/platforms/macos.md](file://docs/platforms/macos.md#L112-L138)
- [apps/macos/Sources/OpenClaw/Resources/Info.plist](file://apps/macos/Sources/OpenClaw/Resources/Info.plist#L23-L33)

### 通知与覆盖层
- NotifyOverlay 提供无通知中心打扰的通知面板，支持自动消失与动画过渡。

**章节来源**
- [apps/macos/Sources/OpenClaw/NotifyOverlay.swift](file://apps/macos/Sources/OpenClaw/NotifyOverlay.swift#L1-L88)

### 运行时定位与版本兼容
- RuntimeLocator 通过 PATH 查找二进制并执行 --version，用于版本兼容性校验。
- 配置文件解析兼容 JSON5，写入元信息并回写。

**章节来源**
- [apps/macos/Sources/OpenClaw/RuntimeLocator.swift](file://apps/macos/Sources/OpenClaw/RuntimeLocator.swift#L113-L135)
- [apps/macos/Sources/OpenClaw/OpenClawConfigFile.swift](file://apps/macos/Sources/OpenClaw/OpenClawConfigFile.swift#L244-L279)

### 与 iOS 节点的协同与数据同步
- macOS 节点以节点身份接入 Gateway；nodes 命令可操作该节点。
- 远程模式下，macOS 通过 SSH 隧道连接远端 Gateway，实现跨设备协同。
- 数据同步依赖 Gateway 协议与通道路由，具体细节参见 Gateway 文档。

**章节来源**
- [docs/nodes/index.md](file://docs/nodes/index.md#L369-L373)
- [docs/platforms/macos.md](file://docs/platforms/macos.md#L200-L220)

## 依赖关系分析
- 平台与构建：最低系统版本与包平台声明一致。
- 运行时：依赖外部 CLI（Node 22+）与 LaunchAgent 管理的 Gateway。
- UI 与协议：依赖 OpenClawKit（协议、聊天 UI、设备模型）与 Sparkle 更新框架。
- 第三方：MenuBarExtraAccess、Subprocess、Logging、Peekaboo（可选 UI 自动化桥接）。

```mermaid
graph LR
Pkg["Package.swift<br/>平台与产品声明"]
Info["Info.plist<br/>系统版本/权限描述"]
App["OpenClaw 应用"]
CLI["openclaw CLI<br/>Node 22+"]
LA["LaunchAgent<br/>ai.openclaw.gateway"]
GK["OpenClawKit<br/>协议/聊天/UI"]
SP["Sparkle<br/>更新"]
Pkg --> App
Info --> App
App --> CLI
App --> LA
App --> GK
App --> SP
```

**图表来源**
- [apps/macos/Package.swift](file://apps/macos/Package.swift#L8-L10)
- [apps/macos/Sources/OpenClaw/Resources/Info.plist](file://apps/macos/Sources/OpenClaw/Resources/Info.plist#L34-L35)
- [docs/platforms/mac/bundled-gateway.md](file://docs/platforms/mac/bundled-gateway.md#L17-L26)

**章节来源**
- [apps/macos/Package.swift](file://apps/macos/Package.swift#L17-L25)
- [apps/macos/Sources/OpenClaw/Resources/Info.plist](file://apps/macos/Sources/OpenClaw/Resources/Info.plist#L44-L61)

## 性能考虑
- 本地模式优先使用 LaunchAgent，减少进程管理开销与日志不可控性。
- 远程模式复用 SSH 隧道，避免频繁重建；控制平面端口稳定，降低握手成本。
- Canvas 本地文件变更自动重载，避免不必要的网络请求。
- system.run 环境变量过滤与最小化白名单，降低注入风险与执行开销。

[本节为通用建议，无需列出章节来源]

## 故障排查指南
- 权限提示消失：退出应用、移除系统设置中的条目、同一路径重新授权；必要时使用 tccutil 清理；部分权限需重启后出现。
- 状态目录在 iCloud：openclaw doctor 会警告并建议迁移到本地路径。
- 仅连接/不安装 LaunchAgent：可通过命令行参数或调试设置强制 attach-only 模式；必要时清理覆盖文件。
- 远程连接失败：核对 SSH 隧道配置与远端可达性；确认控制平面端口映射与 KeepAlive 选项。

**章节来源**
- [docs/platforms/mac/permissions.md](file://docs/platforms/mac/permissions.md#L27-L51)
- [docs/platforms/macos.md](file://docs/platforms/macos.md#L146-L164)
- [docs/platforms/mac/child-process.md](file://docs/platforms/mac/child-process.md#L50-L70)

## 结论
OpenClaw macOS 应用以菜单栏常驻为核心，结合 LaunchAgent 管理的 Gateway、权限统一管理与受控系统命令执行，形成稳定的本地/远程协同方案。遵循本文的系统版本要求、权限与安全策略、安装与配置流程，可获得一致且安全的使用体验。与 iOS 节点通过 Gateway 协同，实现跨设备的数据与能力共享。

[本节为总结，无需列出章节来源]

## 附录

### 开发与打包流程
- 本地运行：从仓库根目录执行脚本重启应用；支持跳过签名与强制签名两种模式。
- 打包与签名：生成 dist/OpenClaw.app，自动选择证书并执行 Team ID 校验；可禁用库验证（仅开发）。

**章节来源**
- [apps/macos/README.md](file://apps/macos/README.md#L3-L65)

### system.run 环境与安全策略（参考）
- 环境变量过滤与合并规则、Shell 包装器的受限白名单、允许“总是”决策的安全解包策略。

**章节来源**
- [src/infra/exec-safe-bin-policy-profiles.ts](file://src/infra/exec-safe-bin-policy-profiles.ts#L294-L315)
- [docs/platforms/macos.md](file://docs/platforms/macos.md#L103-L111)