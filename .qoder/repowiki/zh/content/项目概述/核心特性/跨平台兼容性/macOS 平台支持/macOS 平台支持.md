# macOS 平台支持

<cite>
**本文引用的文件**
- [apps/macos/README.md](file://apps/macos/README.md)
- [apps/macos/Package.swift](file://apps/macos/Package.swift)
- [docs/platforms/macos.md](file://docs/platforms/macos.md)
- [docs/platforms/mac/permissions.md](file://docs/platforms/mac/permissions.md)
- [docs/platforms/mac/voicewake.md](file://docs/platforms/mac/voicewake.md)
- [docs/platforms/mac/xpc.md](file://docs/platforms/mac/xpc.md)
- [scripts/codesign-mac-app.sh](file://scripts/codesign-mac-app.sh)
- [apps/macos/Sources/OpenClaw/AppState.swift](file://apps/macos/Sources/OpenClaw/AppState.swift)
- [apps/macos/Sources/OpenClaw/PermissionManager.swift](file://apps/macos/Sources/OpenClaw/PermissionManager.swift)
- [apps/macos/Sources/OpenClaw/GatewayAutostartPolicy.swift](file://apps/macos/Sources/OpenClaw/GatewayAutostartPolicy.swift)
- [apps/macos/Sources/OpenClaw/GatewayLaunchAgentManager.swift](file://apps/macos/Sources/OpenClaw/GatewayLaunchAgentManager.swift)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/BonjourTypes.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/BonjourTypes.swift)
</cite>

## 目录
1. [简介](#简介)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖关系分析](#依赖关系分析)
7. [性能考虑](#性能考虑)
8. [故障排除指南](#故障排除指南)
9. [结论](#结论)
10. [附录](#附录)

## 简介
本文件面向 OpenClaw 的 macOS 平台支持，系统性阐述菜单栏应用、语音唤醒与推-说模式、WebChat、调试工具、权限管理（含 TCC 与签名）、节点模式与网关协议、开发与打包流程、配置项、性能优化与故障排除等内容。目标读者既包括需要快速上手的开发者，也包括希望深入理解架构与实现细节的技术人员。

## 项目结构
OpenClaw 的 macOS 支持主要由以下部分组成：
- macOS 应用包与可执行目标：菜单栏应用、IPC 库、发现库、调试 CLI
- 文档与脚本：平台说明、权限说明、签名脚本、IPC 架构说明
- 运行时与权限管理：状态机、权限检查与引导、自动启动策略与 LaunchAgent 管理
- 网络与发现：Bonjour 服务类型、远程连接隧道与传输

```mermaid
graph TB
subgraph "macOS 应用包"
OC["OpenClaw 可执行程序"]
IPC["OpenClawIPC 库"]
DISC["OpenClawDiscovery 库"]
CLI["OpenClawMacCLI 调试 CLI"]
end
subgraph "文档"
DOC_MAC["平台说明<br/>macOS App"]
DOC_PERM["权限说明<br/>macOS Permissions"]
DOC_VW["语音唤醒<br/>Voice Wake"]
DOC_XPC["IPC 架构<br/>macOS IPC"]
end
subgraph "脚本"
SIGN["签名脚本<br/>codesign-mac-app.sh"]
PKG["打包脚本<br/>package-mac-app.sh"]
end
OC --> IPC
OC --> DISC
OC --> CLI
OC -. 使用 .-> DOC_MAC
OC -. 使用 .-> DOC_PERM
OC -. 使用 .-> DOC_VW
OC -. 使用 .-> DOC_XPC
SIGN -. 产物 .-> OC
PKG -. 产物 .-> OC
```

**图表来源**
- [apps/macos/Package.swift](file://apps/macos/Package.swift#L6-L16)
- [docs/platforms/macos.md](file://docs/platforms/macos.md#L1-L227)
- [docs/platforms/mac/permissions.md](file://docs/platforms/mac/permissions.md#L1-L51)
- [docs/platforms/mac/voicewake.md](file://docs/platforms/mac/voicewake.md#L1-L68)
- [docs/platforms/mac/xpc.md](file://docs/platforms/mac/xpc.md#L1-L38)
- [scripts/codesign-mac-app.sh](file://scripts/codesign-mac-app.sh#L1-L289)

**章节来源**
- [apps/macos/Package.swift](file://apps/macos/Package.swift#L1-L93)
- [docs/platforms/macos.md](file://docs/platforms/macos.md#L1-L227)

## 核心组件
- 菜单栏应用与状态管理：负责连接模式切换、远程传输、Canvas/peekaboo 等能力开关、心跳、配置同步等。
- 权限管理器：统一处理通知、AppleScript、辅助功能、屏幕录制、麦克风、语音识别、相机、定位等权限的检查与交互式引导。
- 网关与自动启动：根据连接模式决定是否启动本地网关、如何管理 LaunchAgent、如何建立 SSH 隧道。
- 语音唤醒与推-说：基于 Swabble 的唤醒词识别与覆盖层展示，支持右 Option 推-说模式。
- IPC 与节点模式：通过本地 Unix 套接字与 UI 上下文通信，执行 system.run 等需要 TCC 的系统操作；Agent 动作经由 Gateway WebSocket 与 node.invoke 流转。
- 发现与 Bonjour：定义网关服务类型与域名解析规则，支持本地与广域场景。

**章节来源**
- [apps/macos/Sources/OpenClaw/AppState.swift](file://apps/macos/Sources/OpenClaw/AppState.swift#L1-L846)
- [apps/macos/Sources/OpenClaw/PermissionManager.swift](file://apps/macos/Sources/OpenClaw/PermissionManager.swift#L1-L483)
- [apps/macos/Sources/OpenClaw/GatewayAutostartPolicy.swift](file://apps/macos/Sources/OpenClaw/GatewayAutostartPolicy.swift#L1-L14)
- [apps/macos/Sources/OpenClaw/GatewayLaunchAgentManager.swift](file://apps/macos/Sources/OpenClaw/GatewayLaunchAgentManager.swift#L80-L125)
- [docs/platforms/mac/voicewake.md](file://docs/platforms/mac/voicewake.md#L1-L68)
- [docs/platforms/mac/xpc.md](file://docs/platforms/mac/xpc.md#L1-L38)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/BonjourTypes.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/BonjourTypes.swift#L1-L40)

## 架构总览
OpenClaw macOS 应用作为“菜单栏伴侣”，统一持有并维护 TCC 权限，管理本地或远程网关，并向 Agent 提供 macOS 专属能力（Canvas、Camera、Screen、System）。其核心数据流如下：

```mermaid
graph TB
subgraph "用户与界面"
UI["菜单栏/设置面板"]
VC["语音唤醒覆盖层"]
CHAT["WebChat 控制台"]
end
subgraph "macOS 应用"
APP["AppState 状态机"]
PERM["PermissionManager 权限管理"]
GW["Gateway 连接/自动启动"]
IPC["Unix Socket IPC"]
end
subgraph "网关与节点"
GW_WS["Gateway WebSocket"]
NODE["Node Host 服务"]
BRIDGE["PeekabooBridge UI 自动化"]
end
subgraph "系统与硬件"
MIC["麦克风/语音识别"]
SR["屏幕录制"]
SYS["系统命令 system.run"]
end
UI --> APP
VC --> APP
CHAT --> APP
APP --> PERM
APP --> GW
GW --> GW_WS
GW_WS --> NODE
NODE --> IPC
IPC --> SYS
PERM --> MIC
PERM --> SR
APP --> BRIDGE
```

**图表来源**
- [docs/platforms/macos.md](file://docs/platforms/macos.md#L15-L73)
- [docs/platforms/mac/xpc.md](file://docs/platforms/mac/xpc.md#L10-L38)
- [apps/macos/Sources/OpenClaw/AppState.swift](file://apps/macos/Sources/OpenClaw/AppState.swift#L168-L240)
- [apps/macos/Sources/OpenClaw/PermissionManager.swift](file://apps/macos/Sources/OpenClaw/PermissionManager.swift#L25-L52)

## 详细组件分析

### 菜单栏应用与状态管理（AppState）
- 连接模式与远程传输：支持 local/remote/unconfigured 三种模式，远程模式下可选择 ssh/direct 两种传输；自动同步配置到 OpenClaw 配置文件。
- 能力开关：包括 Canvas、PeekabooBridge、心跳、Dock 图标显示、图标动画、执行审批模式等。
- 语音唤醒与推-说：记录触发词、音色、麦克风与语言设置；在启用时刷新语音运行时；提供全局触发词同步。
- 生命周期与初始化：读取 UserDefaults、迁移旧配置、监听配置文件变化、启动 LaunchAgent 状态查询、初始化语音与推-说。

```mermaid
classDiagram
class AppState {
+bool isPaused
+bool launchAtLogin
+bool onboardingSeen
+bool debugPaneEnabled
+bool swabbleEnabled
+[String] swabbleTriggerWords
+VoiceWakeChime voiceWakeTriggerChime
+VoiceWakeChime voiceWakeSendChime
+bool iconAnimationsEnabled
+bool showDockIcon
+String voiceWakeMicID
+String voiceWakeMicName
+String voiceWakeLocaleID
+[String] voiceWakeAdditionalLocaleIDs
+bool voicePushToTalkEnabled
+bool talkEnabled
+String? seamColorHex
+IconOverrideSelection iconOverride
+bool canvasEnabled
+ExecApprovalQuickMode execApprovalMode
+bool peekabooBridgeEnabled
+ConnectionMode connectionMode
+RemoteTransport remoteTransport
+String remoteTarget
+String remoteUrl
+String remoteToken
+String remoteIdentity
+String remoteProjectRoot
+String remoteCliPath
+setVoiceWakeEnabled(enabled)
+setTalkEnabled(enabled)
+applyGlobalVoiceWakeTriggers(triggers)
+blinkOnce()
+celebrateSend()
+triggerVoiceEars(ttl)
+stopVoiceEars()
}
```

**图表来源**
- [apps/macos/Sources/OpenClaw/AppState.swift](file://apps/macos/Sources/OpenClaw/AppState.swift#L8-L348)

**章节来源**
- [apps/macos/Sources/OpenClaw/AppState.swift](file://apps/macos/Sources/OpenClaw/AppState.swift#L168-L348)

### 权限管理（PermissionManager）
- 统一权限入口：支持通知、AppleScript、辅助功能、屏幕录制、麦克风、语音识别、相机、定位等。
- 交互式引导：对未授权或未确定的情况，触发系统授权对话；对被拒绝的情况，打开系统设置对应页面。
- 语音唤醒专用：提供 voiceWakePermissionsGranted 与 ensureVoiceWakePermissions，确保麦克风与语音识别权限。
- 监控与轮询：PermissionMonitor 定时轮询权限状态，注册/注销计数控制生命周期。

```mermaid
classDiagram
class PermissionManager {
+ensure(caps, interactive) [Capability : Bool]
+ensureVoiceWakePermissions(interactive) Bool
+voiceWakePermissionsGranted() Bool
+status(caps) [Capability : Bool]
}
class PermissionMonitor {
+register()
+unregister()
+refreshNow()
+status [Capability : Bool]
}
PermissionManager --> PermissionMonitor : "状态更新"
```

**图表来源**
- [apps/macos/Sources/OpenClaw/PermissionManager.swift](file://apps/macos/Sources/OpenClaw/PermissionManager.swift#L12-L227)
- [apps/macos/Sources/OpenClaw/PermissionManager.swift](file://apps/macos/Sources/OpenClaw/PermissionManager.swift#L399-L466)

**章节来源**
- [apps/macos/Sources/OpenClaw/PermissionManager.swift](file://apps/macos/Sources/OpenClaw/PermissionManager.swift#L25-L227)

### 语音唤醒与推-说模式（Swabble 集成）
- 模式：默认唤醒词模式与右 Option 推-说模式；触发后显示覆盖层并自动发送。
- 行为：静默窗口、硬停止、去抖、覆盖层颜色区分已提交/可变文本；转发到活动网关/代理；支持全局触发词同步。
- UI 与状态：EarBoost 动画、发送庆祝动画、短暂 TTL 触发。

```mermaid
flowchart TD
Start(["开始：启用语音唤醒"]) --> CheckPerm["检查麦克风/语音识别权限"]
CheckPerm --> |未授权| Prompt["交互式请求权限"]
Prompt --> Granted{"已授权？"}
Granted --> |否| Deny["禁用语音唤醒"]
Granted --> |是| InitRuntime["初始化语音运行时"]
InitRuntime --> Listen["持续监听唤醒词"]
Listen --> Trigger{"检测到触发词？"}
Trigger --> |否| Listen
Trigger --> |是| ShowOverlay["显示覆盖层/播放提示音"]
ShowOverlay --> Capture["开始录音"]
Capture --> Silence{"静默窗口结束？"}
Silence --> |否| Capture
Silence --> |是| Send["发送并清理状态"]
Send --> Restart["重启监听"]
Restart --> Listen
```

**图表来源**
- [docs/platforms/mac/voicewake.md](file://docs/platforms/mac/voicewake.md#L10-L67)
- [apps/macos/Sources/OpenClaw/AppState.swift](file://apps/macos/Sources/OpenClaw/AppState.swift#L627-L643)

**章节来源**
- [docs/platforms/mac/voicewake.md](file://docs/platforms/mac/voicewake.md#L1-L68)
- [apps/macos/Sources/OpenClaw/AppState.swift](file://apps/macos/Sources/OpenClaw/AppState.swift#L627-L708)

### 网关与节点模式（本地/远程）
- 本地模式：优先连接现有本地网关，否则通过 openclaw gateway install 启动 LaunchAgent；GatewayAutostartPolicy 决策是否启动。
- 远程模式：通过 SSH/Tailscale 连接远端网关，不启动本地进程；在本地启动 node host 服务以便远端网关可达本机。
- LaunchAgent 管理：GatewayLaunchAgentManager 提供状态查询、日志路径解析、重启等能力。

```mermaid
sequenceDiagram
participant User as "用户"
participant App as "AppState"
participant Policy as "GatewayAutostartPolicy"
participant LA as "LaunchAgentManager"
participant GW as "Gateway"
User->>App : 切换连接模式
App->>Policy : shouldStartGateway(mode, paused)
alt 本地且未暂停
App->>LA : ensureInstalled()/kickstart()
LA-->>GW : 启动/重启本地网关
else 远程
App->>GW : 建立 SSH 隧道/WS 连接
end
```

**图表来源**
- [apps/macos/Sources/OpenClaw/GatewayAutostartPolicy.swift](file://apps/macos/Sources/OpenClaw/GatewayAutostartPolicy.swift#L1-L14)
- [apps/macos/Sources/OpenClaw/GatewayLaunchAgentManager.swift](file://apps/macos/Sources/OpenClaw/GatewayLaunchAgentManager.swift#L80-L125)
- [docs/platforms/macos.md](file://docs/platforms/macos.md#L26-L50)

**章节来源**
- [apps/macos/Sources/OpenClaw/GatewayAutostartPolicy.swift](file://apps/macos/Sources/OpenClaw/GatewayAutostartPolicy.swift#L1-L14)
- [apps/macos/Sources/OpenClaw/GatewayLaunchAgentManager.swift](file://apps/macos/Sources/OpenClaw/GatewayLaunchAgentManager.swift#L80-L125)
- [docs/platforms/macos.md](file://docs/platforms/macos.md#L26-L50)

### IPC 与节点模式（system.run 与 UI 上下文）
- 传输：Agent 动作经 Gateway WebSocket 与 node.invoke；system.run 请求通过本地 Unix Socket 传递至 macOS 应用 UI 上下文执行。
- 安全：执行前进行执行审批（Exec approvals），过滤危险环境变量，支持允许列表与“总是允许”策略。
- UI 自动化：PeekabooBridge 用于 UI 自动化场景。

```mermaid
sequenceDiagram
participant Agent as "Agent"
participant GW as "Gateway"
participant Node as "Node Host(WS)"
participant UDS as "Unix Socket"
participant App as "macOS App(UI)"
participant Sys as "系统"
Agent->>GW : node.invoke(system.run(...))
GW->>Node : 转发调用
Node->>UDS : 发送 system.run 请求
UDS->>App : UI 上下文执行
App->>Sys : 执行命令/弹窗审批
Sys-->>App : 输出/错误
App-->>UDS : 返回结果
UDS-->>Node : 结果回传
Node-->>GW : 结果回传
GW-->>Agent : 最终响应
```

**图表来源**
- [docs/platforms/mac/xpc.md](file://docs/platforms/mac/xpc.md#L10-L38)
- [docs/platforms/macos.md](file://docs/platforms/macos.md#L75-L111)

**章节来源**
- [docs/platforms/mac/xpc.md](file://docs/platforms/mac/xpc.md#L1-L38)
- [docs/platforms/macos.md](file://docs/platforms/macos.md#L75-L111)

### 发现与 Bonjour（网关服务）
- 服务类型：_openclaw-gw._tcp，支持本地与广域域名解析。
- 域名规范化：去除尾部点、大小写归一化、与默认 local 域对比。
- 多域支持：同时扫描 local 与广域域名，便于跨网络发现。

**章节来源**
- [apps/shared/OpenClawKit/Sources/OpenClawKit/BonjourTypes.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/BonjourTypes.swift#L1-L40)

## 依赖关系分析
- 包依赖：OpenClaw 应用依赖 OpenClawKit、Swabble、MenuBarExtraAccess、Subprocess、Logging、Sparkle、Peekaboo 等。
- 目标产物：OpenClawIPC、OpenClawDiscovery、OpenClaw（菜单栏应用）、OpenClawMacCLI（调试 CLI）。
- 平台版本：最低 macOS 15。

```mermaid
graph LR
Pkg["Package.swift"] --> OC["OpenClaw 可执行"]
Pkg --> IPC["OpenClawIPC 库"]
Pkg --> DISC["OpenClawDiscovery 库"]
Pkg --> CLI["OpenClawMacCLI 调试 CLI"]
OC --> Kit["OpenClawKit"]
OC --> Swab["Swabble"]
OC --> MB["MenuBarExtraAccess"]
OC --> SP["Subprocess"]
OC --> LG["Logging"]
OC --> SU["Sparkle"]
OC --> PB["Peekaboo"]
```

**图表来源**
- [apps/macos/Package.swift](file://apps/macos/Package.swift#L17-L56)

**章节来源**
- [apps/macos/Package.swift](file://apps/macos/Package.swift#L1-L93)

## 性能考虑
- 语音唤醒：合理设置静默窗口与会话上限，避免长时间占用；覆盖层与提示音应尽量轻量。
- IPC：Unix Socket 通道应避免阻塞 UI 主线程；对超时与重试进行节流。
- 网络发现：Bonjour 多域扫描应限制超时时间，避免阻塞启动流程。
- 权限轮询：PermissionMonitor 的轮询间隔需平衡实时性与 CPU 占用。
- 远程隧道：SSH 隧道复用已有连接，减少频繁重建带来的延迟。

[本节为通用指导，无需特定文件引用]

## 故障排除指南
- 权限提示消失或不弹出
  - 固定运行路径、保持签名与 Bundle ID 不变、使用真实证书签名。
  - 清理系统设置中的应用条目，必要时使用 tccutil 重置相关权限类别。
- 签名与 Team ID 不匹配
  - 打包后会对嵌入二进制进行 Team ID 校验；若不一致，需重新签名框架或在开发阶段开启禁用库验证。
- 打包与签名脚本
  - 使用 codesign-mac-app.sh 自动选择签名身份、添加权限、校验 Team ID；支持跳过校验与禁用库验证等开关。
- 远程连接问题
  - 检查 SSH 隧道端口映射、KeepAlive 与 ExitOnForwardFailure；确认本地端口稳定复用。
- 配置文件与状态目录
  - 避免将状态目录置于 iCloud 或云同步路径，推荐使用本地非同步目录。

**章节来源**
- [docs/platforms/mac/permissions.md](file://docs/platforms/mac/permissions.md#L16-L51)
- [scripts/codesign-mac-app.sh](file://scripts/codesign-mac-app.sh#L32-L56)
- [scripts/codesign-mac-app.sh](file://scripts/codesign-mac-app.sh#L183-L248)
- [docs/platforms/macos.md](file://docs/platforms/macos.md#L146-L164)

## 结论
OpenClaw 的 macOS 平台通过菜单栏应用统一管理权限与网关，结合 Swabble 的语音能力与本地 IPC，实现了安全可控的系统级操作与丰富的 UI 自动化支持。遵循稳定的签名与路径策略、合理的权限与执行审批策略、以及健壮的远程隧道与发现机制，是保障体验与安全的关键。

[本节为总结性内容，无需特定文件引用]

## 附录

### 开发与打包流程（macOS）
- 本地编译与运行
  - 在 apps/macos 目录下使用 swift build/swift run OpenClaw。
  - 使用 OpenClawMacCLI 调试连接与发现逻辑。
- 打包与签名
  - 使用 scripts/package-mac-app.sh 生成并签名 dist/OpenClaw.app。
  - 签名脚本自动选择证书、添加权限、校验 Team ID；支持跳过校验与禁用库验证等开关。
- 常用环境变量
  - SIGN_IDENTITY、ALLOW_ADHOC_SIGNING、CODESIGN_TIMESTAMP、DISABLE_LIBRARY_VALIDATION、SKIP_TEAM_ID_CHECK。

**章节来源**
- [apps/macos/README.md](file://apps/macos/README.md#L1-L65)
- [docs/platforms/macos.md](file://docs/platforms/macos.md#L165-L180)
- [scripts/codesign-mac-app.sh](file://scripts/codesign-mac-app.sh#L13-L25)