# Windows 平台支持

<cite>
**本文引用的文件**
- [docs/platforms/windows.md](file://docs/platforms/windows.md)
- [scripts/install.ps1](file://scripts/install.ps1)
- [src/infra/wsl.ts](file://src/infra/wsl.ts)
- [src/infra/wsl.test.ts](file://src/infra/wsl.test.ts)
- [src/infra/windows-task-restart.ts](file://src/infra/windows-task-restart.ts)
- [src/plugin-sdk/windows-spawn.ts](file://src/plugin-sdk/windows-spawn.ts)
- [extensions/lobster/src/windows-spawn.ts](file://extensions/lobster/src/windows-spawn.ts)
- [src/process/exec.windows.test.ts](file://src/process/exec.windows.test.ts)
- [src/security/windows-acl.ts](file://src/security/windows-acl.ts)
- [src/daemon/runtime-hints.windows-paths.test.ts](file://src/daemon/runtime-hints.windows-paths.test.ts)
- [src/cli/windows-argv.ts](file://src/cli/windows-argv.ts)
- [src/infra/path-prepend.ts](file://src/infra/path-prepend.ts)
- [docs/tools/browser-wsl2-windows-remote-cdp-troubleshooting.md](file://docs/tools/browser-wsl2-windows-remote-cdp-troubleshooting.md)
- [src/commands/configure.daemon.test.ts](file://src/commands/configure.daemon.test.ts)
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
本文件面向在 Windows 平台上部署与运行 OpenClaw 的用户，重点覆盖以下方面：
- Windows 平台推荐通过 WSL2（Ubuntu）安装与运行，以获得一致的 Linux 运行时与工具链兼容性
- WSL2 集成：WSL 环境检测、WSL2 特性识别、跨命名空间浏览器控制与扩展中继
- Windows 环境下的权限管理、路径处理、进程管理与服务重启策略
- WSL2 配置与端口转发、Windows 启动链路、远程 Chrome CDP 调试与扩展中继排障
- Windows 开发与部署指南：PowerShell 安装脚本、Git Bash 使用、WSL2 设置要点
- Windows 平台特有配置项、性能优化建议与常见问题解决方案

## 项目结构
围绕 Windows 支持的关键目录与文件：
- 文档与指引：docs/platforms/windows.md、docs/tools/browser-wsl2-windows-remote-cdp-troubleshooting.md
- 安装与环境：scripts/install.ps1
- WSL2 检测与集成：src/infra/wsl.ts、src/infra/wsl.test.ts
- Windows 进程与命令包装：src/plugin-sdk/windows-spawn.ts、extensions/lobster/src/windows-spawn.ts、src/process/exec.windows.test.ts
- Windows 权限与 ACL：src/security/windows-acl.ts
- Windows 路径与环境变量：src/cli/windows-argv.ts、src/infra/path-prepend.ts
- Windows 任务计划与重启：src/infra/windows-task-restart.ts
- 运行时提示与日志路径：src/daemon/runtime-hints.windows-paths.test.ts
- WSL2 守护安装回退：src/commands/configure.daemon.test.ts

```mermaid
graph TB
subgraph "Windows 主机"
PS["PowerShell 安装脚本<br/>scripts/install.ps1"]
SCH["任务计划程序<br/>schtasks"]
ACL["icacls 权限检查<br/>src/security/windows-acl.ts"]
end
subgraph "WSL2 分发版"
WSL["WSL 环境检测<br/>src/infra/wsl.ts"]
GW["OpenClaw 网关/守护"]
SPAWN["Windows 命令包装<br/>src/plugin-sdk/windows-spawn.ts"]
end
PS --> GW
SCH --> GW
ACL --> GW
WSL --> GW
SPAWN --> GW
```

**图表来源**
- [scripts/install.ps1](file://scripts/install.ps1#L1-L330)
- [src/infra/wsl.ts](file://src/infra/wsl.ts#L1-L71)
- [src/plugin-sdk/windows-spawn.ts](file://src/plugin-sdk/windows-spawn.ts#L1-L300)
- [src/security/windows-acl.ts](file://src/security/windows-acl.ts#L1-L364)

**章节来源**
- [docs/platforms/windows.md](file://docs/platforms/windows.md#L1-L204)
- [scripts/install.ps1](file://scripts/install.ps1#L1-L330)

## 核心组件
- WSL2 环境检测与同步/异步判定：用于区分 WSL 与 WSL2，避免在非 Linux 平台误判
- Windows 命令解析与包装：统一处理 .cmd/.bat 包装器、Node 入口、可执行入口与 Shell 回退
- Windows 权限与 ACL：解析并分类 ACL 条目，生成重置命令，保障最小暴露面
- Windows 路径与环境变量：大小写不敏感的 PATH 键查找与合并，确保 Windows 环境下工具链可用
- Windows 任务计划与重启：通过任务计划程序触发网关重启，带重试与清理逻辑
- 运行时提示与日志路径：在不同平台输出一致的运行时提示，便于诊断
- WSL2 守护安装回退：在 WSL 环境下对 systemd 不可用场景进行降级处理

**章节来源**
- [src/infra/wsl.ts](file://src/infra/wsl.ts#L1-L71)
- [src/plugin-sdk/windows-spawn.ts](file://src/plugin-sdk/windows-spawn.ts#L1-L300)
- [src/security/windows-acl.ts](file://src/security/windows-acl.ts#L1-L364)
- [src/infra/path-prepend.ts](file://src/infra/path-prepend.ts#L1-L79)
- [src/infra/windows-task-restart.ts](file://src/infra/windows-task-restart.ts#L1-L73)
- [src/daemon/runtime-hints.windows-paths.test.ts](file://src/daemon/runtime-hints.windows-paths.test.ts#L1-L31)
- [src/commands/configure.daemon.test.ts](file://src/commands/configure.daemon.test.ts#L131-L155)

## 架构总览
下图展示 Windows 主机与 WSL2 分发版之间的交互，以及关键模块如何协同工作：

```mermaid
graph TB
subgraph "Windows 主机"
P["PowerShell 安装脚本<br/>install.ps1"]
T["任务计划程序<br/>schtasks"]
A["icacls 权限检查<br/>windows-acl.ts"]
end
subgraph "WSL2 分发版"
D["WSL 环境检测<br/>wsl.ts"]
G["OpenClaw 网关/守护"]
S["命令包装<br/>plugin-sdk/windows-spawn.ts"]
R["运行时提示<br/>runtime-hints.windows-paths.test.ts"]
end
P --> G
T --> G
A --> G
D --> G
S --> G
R --> G
```

**图表来源**
- [scripts/install.ps1](file://scripts/install.ps1#L1-L330)
- [src/infra/wsl.ts](file://src/infra/wsl.ts#L1-L71)
- [src/plugin-sdk/windows-spawn.ts](file://src/plugin-sdk/windows-spawn.ts#L1-L300)
- [src/security/windows-acl.ts](file://src/security/windows-acl.ts#L1-L364)
- [src/daemon/runtime-hints.windows-paths.test.ts](file://src/daemon/runtime-hints.windows-paths.test.ts#L1-L31)

## 详细组件分析

### WSL2 环境检测与集成
- 同步检测：优先检查 WSL 环境变量；若失败则读取 /proc/version 判断是否包含 “microsoft” 或 “wsl”
- 异步检测：在 Linux 平台下读取 /proc/sys/kernel/osrelease，缓存结果以提升性能
- WSL2 识别：基于内核版本字符串判断是否为 WSL2 或 Microsoft 标准内核

```mermaid
flowchart TD
Start(["进入 isWSL/isWSLSync/isWSL2Sync"]) --> CheckEnv["检查 WSL 环境变量"]
CheckEnv --> |存在| ReturnTrue["返回 true"]
CheckEnv --> |不存在| PlatformCheck{"平台是否为 linux?"}
PlatformCheck --> |否| ReturnFalse["返回 false"]
PlatformCheck --> |是| ReadProc["读取 /proc/version 或 /proc/sys/kernel/osrelease"]
ReadProc --> Match{"是否包含 'microsoft'/'wsl'/'microsoft-standard'?"}
Match --> |是| ReturnTrue
Match --> |否| ReturnFalse
```

**图表来源**
- [src/infra/wsl.ts](file://src/infra/wsl.ts#L1-L71)

**章节来源**
- [src/infra/wsl.ts](file://src/infra/wsl.ts#L1-L71)
- [src/infra/wsl.test.ts](file://src/infra/wsl.test.ts#L1-L101)

### Windows 命令解析与包装（spawn）
- 解析策略：
  - JS/CJS/MJS 文件：直接以 Node 可执行入口运行，并隐藏窗口
  - .cmd/.bat 包装器：尝试从包装器解析实际可执行入口（含 package.json bin 字段），若无法解析则按策略决定是否回退到 Shell 执行
  - 其他可执行：直接调用
- 统一输出：materializeWindowsSpawnProgram 将候选解析转换为最终调用参数，包含命令、argv、分辨率类型与是否隐藏窗口

```mermaid
classDiagram
class WindowsSpawnProgramCandidate {
+string command
+string[] leadingArgv
+string resolution
+boolean windowsHide
}
class WindowsSpawnProgram {
+string command
+string[] leadingArgv
+string resolution
+boolean shell
+boolean windowsHide
}
class WindowsSpawnInvocation {
+string command
+string[] argv
+string resolution
+boolean shell
+boolean windowsHide
}
WindowsSpawnProgramCandidate --> WindowsSpawnProgram : "应用策略"
WindowsSpawnProgram --> WindowsSpawnInvocation : "物化为调用"
```

**图表来源**
- [src/plugin-sdk/windows-spawn.ts](file://src/plugin-sdk/windows-spawn.ts#L1-L300)

**章节来源**
- [src/plugin-sdk/windows-spawn.ts](file://src/plugin-sdk/windows-spawn.ts#L1-L300)
- [extensions/lobster/src/windows-spawn.ts](file://extensions/lobster/src/windows-spawn.ts#L1-L37)
- [src/process/exec.windows.test.ts](file://src/process/exec.windows.test.ts#L1-L115)

### Windows 权限与 ACL 管理
- 用户主体解析：根据 USERNAME/USERDOMAIN 或当前系统用户解析受信主体
- ACL 条目解析：解析 icacls 输出，过滤 DENY 权限与继承标志，提取读写能力
- 分类：将主体分为“受信”、“世界”、“组”，支持本地化名称与 SID
- 总结与重置：生成摘要字符串，或生成重置命令（移除继承、授予用户与 SYSTEM 最小权限）

```mermaid
flowchart TD
A["执行 icacls /sid"] --> B["解析输出为 ACE 条目"]
B --> C{"是否 DENY 或无有效权利?"}
C --> |是| Skip["跳过该条目"]
C --> |否| Classify["分类主体: 受信/世界/组"]
Classify --> Summarize["汇总为受信/世界/组三类"]
Summarize --> Reset["生成重置命令(移除继承/授予用户与SYSTEM)"]
```

**图表来源**
- [src/security/windows-acl.ts](file://src/security/windows-acl.ts#L1-L364)

**章节来源**
- [src/security/windows-acl.ts](file://src/security/windows-acl.ts#L1-L364)

### Windows 路径与环境变量处理
- PATH 键查找：大小写不敏感地定位 PATH/Path 键，避免在 Windows 环境下丢失工具链
- 合并与去重：对预置路径进行去重与顺序保留，合并到现有 PATH 中
- 参数归一化：在 Windows 上对 argv 进行控制字符清理、引号去除与前缀剥离，减少误判

```mermaid
flowchart TD
Start(["准备环境变量"]) --> FindKey["查找 PATH/Path 键"]
FindKey --> Require{"是否要求已存在?"}
Require --> |是且不存在| Exit["退出不做修改"]
Require --> |否或存在| Merge["合并预置路径与现有 PATH"]
Merge --> Dedup["去重并保持顺序"]
Dedup --> WriteBack["写回目标键"]
```

**图表来源**
- [src/infra/path-prepend.ts](file://src/infra/path-prepend.ts#L1-L79)
- [src/cli/windows-argv.ts](file://src/cli/windows-argv.ts#L1-L79)

**章节来源**
- [src/infra/path-prepend.ts](file://src/infra/path-prepend.ts#L1-L79)
- [src/cli/windows-argv.ts](file://src/cli/windows-argv.ts#L1-L79)

### Windows 任务计划与重启
- 通过 schtasks 触发网关重启，带固定重试次数与延迟
- 生成临时批处理脚本，执行后自动删除
- 在失败时记录详细信息，便于诊断

```mermaid
sequenceDiagram
participant Host as "Windows 主机"
participant Task as "任务计划程序"
participant Script as "临时批处理脚本"
participant GW as "OpenClaw 网关"
Host->>Task : 创建重启任务
Host->>Script : 写入脚本内容
Script->>Task : schtasks /Run /TN "<任务名>"
Task-->>GW : 启动/重启网关
Script->>Script : 删除自身
```

**图表来源**
- [src/infra/windows-task-restart.ts](file://src/infra/windows-task-restart.ts#L1-L73)

**章节来源**
- [src/infra/windows-task-restart.ts](file://src/infra/windows-task-restart.ts#L1-L73)

### 运行时提示与日志路径
- 在不同平台输出一致的运行时提示，例如 Darwin 下会将 Windows 驱动器路径转换为显示路径，便于跨平台一致性

**章节来源**
- [src/daemon/runtime-hints.windows-paths.test.ts](file://src/daemon/runtime-hints.windows-paths.test.ts#L1-L31)

### WSL2 守护安装回退
- 在 WSL 环境下探测 systemd 不可用时，将错误视为非致命，继续执行安装流程，避免在只读文件系统或 bus 不可用场景中断

**章节来源**
- [src/commands/configure.daemon.test.ts](file://src/commands/configure.daemon.test.ts#L131-L155)

## 依赖关系分析
- WSL2 检测被多处功能依赖，如守护安装、服务状态探测与网络绑定策略
- Windows 命令包装贯穿插件 SDK 与扩展（如 lobster），保证在 Windows 上稳定执行
- 权限与路径处理为安装、构建与运行期的基础能力，影响工具链可用性与安全边界
- 任务计划与运行时提示为运维与排障提供支撑

```mermaid
graph LR
WSL["wsl.ts"] --> Daemon["守护安装/状态探测"]
WSL --> Browser["浏览器控制/扩展中继"]
Spawn["windows-spawn.ts"] --> Plugins["插件/扩展执行"]
ACL["windows-acl.ts"] --> Security["权限与安全"]
Path["path-prepend.ts"] --> Env["环境变量与工具链"]
Args["windows-argv.ts"] --> Spawn
Task["windows-task-restart.ts"] --> Ops["运维与重启"]
```

**图表来源**
- [src/infra/wsl.ts](file://src/infra/wsl.ts#L1-L71)
- [src/plugin-sdk/windows-spawn.ts](file://src/plugin-sdk/windows-spawn.ts#L1-L300)
- [src/security/windows-acl.ts](file://src/security/windows-acl.ts#L1-L364)
- [src/infra/path-prepend.ts](file://src/infra/path-prepend.ts#L1-L79)
- [src/cli/windows-argv.ts](file://src/cli/windows-argv.ts#L1-L79)
- [src/infra/windows-task-restart.ts](file://src/infra/windows-task-restart.ts#L1-L73)

## 性能考虑
- WSL2 环境检测使用缓存与异步读取，避免重复 IO 与误判
- Windows 命令包装尽量直连可执行入口，减少 Shell 层开销
- 任务重启采用固定延迟与上限重试，平衡恢复速度与资源占用
- 路径合并与去重避免冗余条目导致的 PATH 查询开销

[本节为通用指导，无需特定文件引用]

## 故障排查指南

### WSL2 + Windows 远程 Chrome CDP 排障（分层）
- 选择模式：原始远程 CDP 或 Chrome 扩展中继
- 关键规则：从 Windows 侧验证 Chrome CDP 可达性，再从 WSL2 侧验证可达性
- 控制 UI：在 Windows 打开 http://127.0.0.1:18789/，避免 LAN/IP 导致的不安全来源问题
- 扩展中继：当需要跨命名空间访问时，设置 relayBindHost 为 0.0.0.0
- 常见误导错误：将 UI 不安全来源、令牌缺失、配对问题误认为是 CDP 传输问题

**章节来源**
- [docs/tools/browser-wsl2-windows-remote-cdp-troubleshooting.md](file://docs/tools/browser-wsl2-windows-remote-cdp-troubleshooting.md#L1-L243)

### Windows 安装与启动链路
- PowerShell 安装脚本：自动检测执行策略、Node/Git/包管理器，必要时提示手动安装
- WSL2 启动链路：启用 systemd、安装 OpenClaw、注册开机自启任务
- 守护安装回退：在 WSL 环境下对 systemd 不可用场景进行降级处理

**章节来源**
- [scripts/install.ps1](file://scripts/install.ps1#L1-L330)
- [docs/platforms/windows.md](file://docs/platforms/windows.md#L1-L204)
- [src/commands/configure.daemon.test.ts](file://src/commands/configure.daemon.test.ts#L131-L155)

### 权限与安全
- 使用 ACL 工具检查目标路径的 ACL，必要时执行重置命令，仅授予当前用户与 SYSTEM 最小权限
- 在非英文 Windows 上，icacls /sid 输出 SID 以避免本地化字符编码问题

**章节来源**
- [src/security/windows-acl.ts](file://src/security/windows-acl.ts#L1-L364)

### 路径与环境变量
- 在 Windows 环境下，PATH 键可能为 “Path”（小写），需大小写不敏感查找并合并
- 对 argv 进行控制字符清理与引号去除，避免误判可执行路径

**章节来源**
- [src/infra/path-prepend.ts](file://src/infra/path-prepend.ts#L1-L79)
- [src/cli/windows-argv.ts](file://src/cli/windows-argv.ts#L1-L79)

### 任务重启与状态
- 通过任务计划程序触发重启，失败时记录详细信息
- 在非英语地区，使用数值型 Last Run Result 判断运行状态，避免语言匹配漂移

**章节来源**
- [src/infra/windows-task-restart.ts](file://src/infra/windows-task-restart.ts#L1-L73)

## 结论
- Windows 平台推荐通过 WSL2（Ubuntu）安装与运行 OpenClaw，以获得一致的 Linux 运行时与工具链兼容性
- 代码层面提供了完善的 WSL2 环境检测、Windows 命令包装、权限与 ACL 管理、路径与环境变量处理、任务计划与重启等能力
- 文档与脚本提供了从安装、启动链路到跨命名空间浏览器控制与扩展中继的完整排障路径
- 建议在生产环境中遵循最小权限原则，合理配置 PATH 与 ACL，并通过任务计划程序实现可靠的自启动与重启

[本节为总结，无需特定文件引用]

## 附录

### Windows 开发与部署指南
- PowerShell 安装脚本：自动检测执行策略、Node/Git/包管理器，必要时提示手动安装
- Git Bash 使用：在 WSL2 内部使用 Bash，结合 Windows 工具链
- WSL2 设置：启用 systemd、配置开机自启任务、端口转发与防火墙放通

**章节来源**
- [scripts/install.ps1](file://scripts/install.ps1#L1-L330)
- [docs/platforms/windows.md](file://docs/platforms/windows.md#L1-L204)

### Windows 平台特有配置项与优化建议
- 浏览器扩展中继：relayBindHost 用于跨命名空间绑定
- 日志与运行时提示：在不同平台输出一致的提示，便于诊断
- PATH 冻结修复：避免将安装时 PATH 快照固化到任务脚本中，确保运行时跟随主机 PATH 更新

**章节来源**
- [docs/tools/browser-wsl2-windows-remote-cdp-troubleshooting.md](file://docs/tools/browser-wsl2-windows-remote-cdp-troubleshooting.md#L1-L243)
- [src/daemon/runtime-hints.windows-paths.test.ts](file://src/daemon/runtime-hints.windows-paths.test.ts#L1-L31)