# Windows 平台

<cite>
**本文引用的文件**
- [docs/platforms/windows.md](file://docs/platforms/windows.md)
- [scripts/install.ps1](file://scripts/install.ps1)
- [src/daemon/service.ts](file://src/daemon/service.ts)
- [src/daemon/runtime-hints.ts](file://src/daemon/runtime-hints.ts)
- [src/daemon/schtasks.ts](file://src/daemon/schtasks.ts)
- [src/daemon/cmd-argv.ts](file://src/daemon/cmd-argv.ts)
- [src/infra/wsl.ts](file://src/infra/wsl.ts)
- [docs/tools/browser-wsl2-windows-remote-cdp-troubleshooting.md](file://docs/tools/browser-wsl2-windows-remote-cdp-troubleshooting.md)
- [src/security/windows-acl.ts](file://src/security/windows-acl.ts)
- [src/agents/shell-utils.ts](file://src/agents/shell-utils.ts)
- [src/plugin-sdk/windows-spawn.ts](file://src/plugin-sdk/windows-spawn.ts)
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
本章节面向 Windows 用户，提供 OpenClaw 在 Windows 平台上的兼容性说明与实践指南。内容涵盖：
- 支持范围与系统要求
- 安装方法与服务配置
- 与 Windows 系统服务（计划任务）的集成
- 权限与安全策略（含 ACL 检查与修复）
- 性能优化建议与资源使用提示
- WSL2 集成方案与跨主机浏览器控制（Windows + WSL2 + Chrome）

## 项目结构
围绕 Windows 平台的关键目录与文件：
- 文档与安装脚本：docs/platforms/windows.md、scripts/install.ps1
- 服务与计划任务：src/daemon/service.ts、src/daemon/schtasks.ts、src/daemon/runtime-hints.ts
- 命令行参数与批处理转义：src/daemon/cmd-argv.ts
- WSL2 检测与集成：src/infra/wsl.ts
- 浏览器远程 CDP 故障排查：docs/tools/browser-wsl2-windows-remote-cdp-troubleshooting.md
- Windows 权限与 ACL：src/security/windows-acl.ts
- Shell 选择与 Windows 执行：src/agents/shell-utils.ts、src/plugin-sdk/windows-spawn.ts

```mermaid
graph TB
subgraph "Windows 平台"
A["PowerShell 安装脚本<br/>scripts/install.ps1"]
B["Windows 计划任务服务适配<br/>src/daemon/schtasks.ts"]
C["平台服务解析<br/>src/daemon/service.ts"]
D["运行日志与启动提示<br/>src/daemon/runtime-hints.ts"]
E["命令行参数与批处理转义<br/>src/daemon/cmd-argv.ts"]
F["WSL2 检测与状态<br/>src/infra/wsl.ts"]
G["Windows 权限与 ACL<br/>src/security/windows-acl.ts"]
H["PowerShell 选择与执行<br/>src/agents/shell-utils.ts"]
I["Windows 可执行解析<br/>src/plugin-sdk/windows-spawn.ts"]
end
A --> C
C --> B
B --> D
B --> E
F --> C
H --> I
G --> C
```

**图表来源**
- [scripts/install.ps1](file://scripts/install.ps1#L1-L330)
- [src/daemon/service.ts](file://src/daemon/service.ts#L69-L106)
- [src/daemon/schtasks.ts](file://src/daemon/schtasks.ts#L21-L61)
- [src/daemon/runtime-hints.ts](file://src/daemon/runtime-hints.ts#L8-L30)
- [src/daemon/cmd-argv.ts](file://src/daemon/cmd-argv.ts#L4-L26)
- [src/infra/wsl.ts](file://src/infra/wsl.ts#L10-L49)
- [src/security/windows-acl.ts](file://src/security/windows-acl.ts#L280-L319)
- [src/agents/shell-utils.ts](file://src/agents/shell-utils.ts#L5-L39)
- [src/plugin-sdk/windows-spawn.ts](file://src/plugin-sdk/windows-spawn.ts#L60-L92)

**章节来源**
- [docs/platforms/windows.md](file://docs/platforms/windows.md#L1-L204)
- [scripts/install.ps1](file://scripts/install.ps1#L1-L330)
- [src/daemon/service.ts](file://src/daemon/service.ts#L69-L106)
- [src/daemon/schtasks.ts](file://src/daemon/schtasks.ts#L21-L61)
- [src/daemon/runtime-hints.ts](file://src/daemon/runtime-hints.ts#L8-L30)
- [src/daemon/cmd-argv.ts](file://src/daemon/cmd-argv.ts#L4-L26)
- [src/infra/wsl.ts](file://src/infra/wsl.ts#L10-L49)
- [docs/tools/browser-wsl2-windows-remote-cdp-troubleshooting.md](file://docs/tools/browser-wsl2-windows-remote-cdp-troubleshooting.md#L1-L243)
- [src/security/windows-acl.ts](file://src/security/windows-acl.ts#L280-L319)
- [src/agents/shell-utils.ts](file://src/agents/shell-utils.ts#L5-L39)
- [src/plugin-sdk/windows-spawn.ts](file://src/plugin-sdk/windows-spawn.ts#L60-L92)

## 核心组件
- 平台服务适配器：根据操作系统选择 LaunchAgent（macOS）、systemd（Linux）或 Scheduled Task（Windows），统一安装、卸载、启停与状态读取接口。
- 计划任务（Scheduled Task）：负责在 Windows 上注册、运行、停止、重启与查询网关服务状态，生成批处理脚本并处理环境变量与工作目录。
- 运行日志与启动提示：按平台输出日志与启动命令提示，Windows 使用 schtasks 查询任务信息。
- 安装脚本：PowerShell 自动化安装，检测执行策略、Node.js/Git，支持 npm 与 git 两种安装路径，并自动将全局二进制加入 PATH。
- WSL2 集成：WSL2 检测、分步安装指南、systemd 启用、WSL 端口转发到 Windows 的 netsh/portproxy 方案。
- 权限与 ACL：基于 icacls 的 ACL 解析与摘要，支持信任主体识别、世界可写条目识别与重置命令生成。
- Shell 与可执行解析：优先 PowerShell 7，回退至 Windows PowerShell 5.1；Windows 可执行解析与 PATHEXT 处理。

**章节来源**
- [src/daemon/service.ts](file://src/daemon/service.ts#L69-L106)
- [src/daemon/schtasks.ts](file://src/daemon/schtasks.ts#L222-L282)
- [src/daemon/runtime-hints.ts](file://src/daemon/runtime-hints.ts#L26-L28)
- [scripts/install.ps1](file://scripts/install.ps1#L271-L330)
- [src/infra/wsl.ts](file://src/infra/wsl.ts#L10-L49)
- [src/security/windows-acl.ts](file://src/security/windows-acl.ts#L280-L319)
- [src/agents/shell-utils.ts](file://src/agents/shell-utils.ts#L5-L39)
- [src/plugin-sdk/windows-spawn.ts](file://src/plugin-sdk/windows-spawn.ts#L60-L92)

## 架构总览
下图展示 Windows 平台安装与服务管理的整体流程，包括安装脚本、服务适配器与计划任务之间的交互。

```mermaid
sequenceDiagram
participant U as "用户"
participant PS as "PowerShell 安装脚本<br/>scripts/install.ps1"
participant SVC as "服务适配器<br/>src/daemon/service.ts"
participant SCH as "计划任务<br/>src/daemon/schtasks.ts"
participant RT as "运行提示<br/>src/daemon/runtime-hints.ts"
U->>PS : 运行安装脚本
PS->>PS : 检测执行策略/Node/Git
PS->>PS : 选择 npm 或 git 安装
PS-->>U : 输出安装结果
U->>SVC : 调用 openclaw gateway install
SVC->>SCH : installScheduledTask(...)
SCH->>SCH : 生成批处理脚本/设置环境
SCH-->>SVC : 注册计划任务并运行
SVC-->>RT : 生成平台启动提示
RT-->>U : 输出 schtasks 查询命令
```

**图表来源**
- [scripts/install.ps1](file://scripts/install.ps1#L271-L330)
- [src/daemon/service.ts](file://src/daemon/service.ts#L94-L105)
- [src/daemon/schtasks.ts](file://src/daemon/schtasks.ts#L222-L282)
- [src/daemon/runtime-hints.ts](file://src/daemon/runtime-hints.ts#L26-L28)

## 详细组件分析

### Windows 安装与系统要求
- 支持路径
  - 官方推荐通过 WSL2（Ubuntu）安装与运行，确保工具链一致性与兼容性。
  - 也可直接在 Windows 上安装，但需满足 Node.js 22+、Git、PowerShell 执行策略等前置条件。
- 安装脚本能力
  - 自动检测并尝试 winget/choco/scoop 安装 Node.js LTS。
  - 支持 npm 与 git 两种安装方式，git 安装会构建并生成 openclaw.cmd 包装器。
  - 将 npm 全局 bin 目录加入用户 PATH，便于后续直接调用 openclaw。
- 执行策略与权限
  - 若当前进程执行策略受限，脚本尝试设置为 RemoteSigned；否则提示手动调整或以管理员身份运行。
  - 首次安装需要网络与包管理器可用，失败时提供明确错误与修复建议。

**章节来源**
- [docs/platforms/windows.md](file://docs/platforms/windows.md#L19-L50)
- [scripts/install.ps1](file://scripts/install.ps1#L42-L80)
- [scripts/install.ps1](file://scripts/install.ps1#L102-L162)
- [scripts/install.ps1](file://scripts/install.ps1#L202-L258)
- [scripts/install.ps1](file://scripts/install.ps1#L270-L330)

### Windows 服务管理与系统集成
- 服务适配器
  - 在 Windows 上映射为“计划任务”，提供统一的安装/卸载/启停/状态查询接口。
- 计划任务实现
  - 自动生成批处理脚本，写入工作目录、环境变量与命令行参数。
  - 使用 schtasks 创建任务，支持以受限权限运行（LIMITED）。
  - 提供停止、重启、查询状态与缺失单元检测。
- 运行提示
  - 生成 schtasks 查询命令，便于用户查看任务最后运行时间与结果码。

```mermaid
flowchart TD
Start(["开始：installScheduledTask"]) --> Assert["检查 schtasks 可用性"]
Assert --> Build["生成批处理脚本<br/>写入工作目录/环境/命令"]
Build --> Create["schtasks /Create 注册任务"]
Create --> Run["schtasks /Run 立即运行"]
Run --> Done(["完成：返回脚本路径"])
```

**图表来源**
- [src/daemon/schtasks.ts](file://src/daemon/schtasks.ts#L222-L282)

**章节来源**
- [src/daemon/service.ts](file://src/daemon/service.ts#L94-L105)
- [src/daemon/schtasks.ts](file://src/daemon/schtasks.ts#L222-L282)
- [src/daemon/runtime-hints.ts](file://src/daemon/runtime-hints.ts#L26-L28)

### 权限配置与安全策略
- ACL 解析与摘要
  - 通过 icacls /sid 输出解析 ACE 条目，区分信任主体、世界可写与组条目。
  - 支持本地化账户名与 SID 的归一化处理，避免非英语系统误判。
- ACL 重置命令
  - 生成针对目标路径的重置命令，回收继承并授予当前用户与 SYSTEM 完全权限。
- Shell 与可执行解析
  - 优先 PowerShell 7（pwsh.exe），若不可用回退至 Windows PowerShell 5.1（powershell.exe）。
  - Windows 可执行解析遵循 PATHEXT 与 PATH，支持大小写扩展名匹配。

```mermaid
flowchart TD
A["输入：目标路径/环境"] --> B["icacls /sid 获取 ACE 列表"]
B --> C["解析 ACE 条目<br/>过滤 DENY/继承标志"]
C --> D["分类：信任主体/世界/组"]
D --> E["生成摘要与重置命令"]
E --> F["输出：trusted/world/group 条目"]
```

**图表来源**
- [src/security/windows-acl.ts](file://src/security/windows-acl.ts#L280-L319)
- [src/security/windows-acl.ts](file://src/security/windows-acl.ts#L332-L363)

**章节来源**
- [src/security/windows-acl.ts](file://src/security/windows-acl.ts#L280-L319)
- [src/security/windows-acl.ts](file://src/security/windows-acl.ts#L332-L363)
- [src/agents/shell-utils.ts](file://src/agents/shell-utils.ts#L5-L39)
- [src/plugin-sdk/windows-spawn.ts](file://src/plugin-sdk/windows-spawn.ts#L60-L92)

### WSL2 集成与跨主机浏览器控制
- WSL2 检测
  - 通过环境变量与内核版本字符串判断是否在 WSL2 中运行。
- 分步安装
  - 安装 WSL2 与 Ubuntu，启用 systemd，关闭后重启生效。
  - 在 WSL2 内完成 OpenClaw 的克隆、依赖安装与构建。
- 端口转发（LAN 访问）
  - 使用 netsh interface portproxy 将 Windows 端口转发到 WSL IP。
  - 需在 WSL 重启后刷新规则，并在防火墙放行相应端口。
- 跨主机浏览器控制
  - Windows Chrome 与 WSL2 Gateway 的 CDP 连通性验证与分层排查。
  - 控制 UI 必须使用 http://127.0.0.1:18789/，避免不安全来源导致的认证问题。
  - 如需扩展中继跨命名空间访问，需显式配置 relayBindHost。

```mermaid
sequenceDiagram
participant Win as "Windows 主机"
participant WSL as "WSL2 发行版"
participant GW as "OpenClaw Gateway"
participant Chrome as "Windows Chrome"
Win->>WSL : 启动 WSLsystemd 已启用
WSL->>GW : 启动 Gateway127.0.0.1 : 18789
Win->>Chrome : 启动 ChromeCDP 端口
WSL->>Win : netsh portproxy 映射端口
WSL->>GW : curl /json/version 与 /json/list
Win->>Chrome : 打开 http : //127.0.0.1 : 18789/
WSL->>GW : openclaw browser tabs
GW-->>WSL : 返回标签页列表
```

**图表来源**
- [docs/platforms/windows.md](file://docs/platforms/windows.md#L79-L101)
- [docs/platforms/windows.md](file://docs/platforms/windows.md#L109-L146)
- [docs/tools/browser-wsl2-windows-remote-cdp-troubleshooting.md](file://docs/tools/browser-wsl2-windows-remote-cdp-troubleshooting.md#L83-L121)
- [docs/tools/browser-wsl2-windows-remote-cdp-troubleshooting.md](file://docs/tools/browser-wsl2-windows-remote-cdp-troubleshooting.md#L172-L187)

**章节来源**
- [src/infra/wsl.ts](file://src/infra/wsl.ts#L10-L49)
- [docs/platforms/windows.md](file://docs/platforms/windows.md#L147-L204)
- [docs/tools/browser-wsl2-windows-remote-cdp-troubleshooting.md](file://docs/tools/browser-wsl2-windows-remote-cdp-troubleshooting.md#L1-L243)

### 命令行参数与批处理转义
- 参数转义与解析
  - 对批处理脚本参数进行引号、百分号与插入符转义，避免特殊字符破坏解析。
  - 解析命令行时保留反斜杠与 UNC 路径，确保 Windows 路径正确传递。
- 计划任务脚本渲染
  - 生成 @echo off 脚本，设置工作目录与环境变量，最后执行命令行。

**章节来源**
- [src/daemon/cmd-argv.ts](file://src/daemon/cmd-argv.ts#L4-L26)
- [src/daemon/schtasks.ts](file://src/daemon/schtasks.ts#L182-L200)

## 依赖关系分析
- 平台服务适配器依赖于各平台的服务实现（macOS/Linux/Windows），在 Windows 下通过计划任务实现。
- 计划任务模块依赖命令行参数转义与解析模块，确保脚本渲染正确。
- 安装脚本与服务适配器共同决定最终的安装体验与启动提示。
- WSL2 检测与端口转发文档为跨主机场景提供支撑。
- 权限与 ACL 模块为安全配置提供基础能力。

```mermaid
graph LR
SVC["service.ts"] --> SCH["schtasks.ts"]
SCH --> CMD["cmd-argv.ts"]
INST["install.ps1"] --> SVC
WSL["wsl.ts"] --> SVC
ACL["windows-acl.ts"] --> SVC
PSU["shell-utils.ts"] --> SPAWN["plugin-sdk/windows-spawn.ts"]
```

**图表来源**
- [src/daemon/service.ts](file://src/daemon/service.ts#L69-L106)
- [src/daemon/schtasks.ts](file://src/daemon/schtasks.ts#L21-L61)
- [src/daemon/cmd-argv.ts](file://src/daemon/cmd-argv.ts#L4-L26)
- [scripts/install.ps1](file://scripts/install.ps1#L271-L330)
- [src/infra/wsl.ts](file://src/infra/wsl.ts#L10-L49)
- [src/security/windows-acl.ts](file://src/security/windows-acl.ts#L280-L319)
- [src/agents/shell-utils.ts](file://src/agents/shell-utils.ts#L5-L39)
- [src/plugin-sdk/windows-spawn.ts](file://src/plugin-sdk/windows-spawn.ts#L60-L92)

**章节来源**
- [src/daemon/service.ts](file://src/daemon/service.ts#L69-L106)
- [src/daemon/schtasks.ts](file://src/daemon/schtasks.ts#L21-L61)
- [src/daemon/cmd-argv.ts](file://src/daemon/cmd-argv.ts#L4-L26)
- [scripts/install.ps1](file://scripts/install.ps1#L271-L330)
- [src/infra/wsl.ts](file://src/infra/wsl.ts#L10-L49)
- [src/security/windows-acl.ts](file://src/security/windows-acl.ts#L280-L319)
- [src/agents/shell-utils.ts](file://src/agents/shell-utils.ts#L5-L39)
- [src/plugin-sdk/windows-spawn.ts](file://src/plugin-sdk/windows-spawn.ts#L60-L92)

## 性能考虑
- WSL2 端口转发
  - netsh portproxy 会在 WSL 重启后失效，需刷新规则；建议在登录时通过计划任务自动执行刷新。
- 浏览器控制
  - 使用 Windows Chrome 的 CDP 端点时，先在 Windows 本地验证端点可达，再从 WSL2 验证；避免因网络/防火墙导致的超时误判。
- Shell 选择
  - 优先 PowerShell 7（pwsh.exe）以获得更好的命令链支持；若不可用再回退至 Windows PowerShell 5.1（powershell.exe）。

**章节来源**
- [docs/platforms/windows.md](file://docs/platforms/windows.md#L130-L146)
- [docs/tools/browser-wsl2-windows-remote-cdp-troubleshooting.md](file://docs/tools/browser-wsl2-windows-remote-cdp-troubleshooting.md#L83-L121)
- [src/agents/shell-utils.ts](file://src/agents/shell-utils.ts#L5-L39)

## 故障排查指南
- 安装失败
  - 执行策略受限：脚本会尝试设置为 RemoteSigned；若失败，请以管理员身份设置 LocalMachine 策略或临时使用 Process 策略。
  - Node.js/Git 缺失：脚本会尝试 winget/choco/scoop 安装；若均失败，请手动安装并确保 PATH 生效。
- 服务安装失败（Windows）
  - schtasks 不可用或权限不足：请以管理员身份运行 PowerShell 并重试；必要时跳过服务安装。
  - 任务状态异常：使用运行提示中的查询命令查看 Last Run Result 与状态。
- WSL2 端口转发
  - WSL IP 变更：重启后需删除并重建 portproxy 规则；同时在防火墙放行对应端口。
- 控制 UI 与认证
  - 控制 UI 必须使用 http://127.0.0.1:18789/，避免不安全来源导致的认证问题。
  - 确保 gateway.controlUi.allowedOrigins 与实际页面来源一致。
- 权限与 ACL
  - 使用 ACL 摘要识别世界可写条目；必要时执行重置命令回收权限。

**章节来源**
- [scripts/install.ps1](file://scripts/install.ps1#L42-L80)
- [src/daemon/schtasks.ts](file://src/daemon/schtasks.ts#L213-L220)
- [src/daemon/schtasks.ts](file://src/daemon/schtasks.ts#L264-L269)
- [src/daemon/runtime-hints.ts](file://src/daemon/runtime-hints.ts#L26-L28)
- [docs/platforms/windows.md](file://docs/platforms/windows.md#L130-L146)
- [docs/tools/browser-wsl2-windows-remote-cdp-troubleshooting.md](file://docs/tools/browser-wsl2-windows-remote-cdp-troubleshooting.md#L69-L78)
- [src/security/windows-acl.ts](file://src/security/windows-acl.ts#L332-L363)

## 结论
- Windows 平台推荐通过 WSL2（Ubuntu）安装与运行，以获得最佳兼容性与工具链一致性。
- 安装脚本提供自动化前置条件检测与安装路径选择，服务适配器在 Windows 上通过计划任务实现统一生命周期管理。
- 权限与 ACL 检查为安全配置提供基础，结合 PowerShell 选择与可执行解析提升跨平台稳定性。
- WSL2 集成与端口转发方案支持跨主机浏览器控制与服务暴露，配合分层故障排查可快速定位问题。

## 附录
- 安装与更新参考：[Windows 平台文档](file://docs/platforms/windows.md#L19-L50)
- WSL2 端口转发与防火墙放行：[Windows 平台文档](file://docs/platforms/windows.md#L109-L146)
- 跨主机浏览器 CDP 故障排查：[WSL2 + Windows + 远程 Chrome CDP 故障排查](file://docs/tools/browser-wsl2-windows-remote-cdp-troubleshooting.md#L1-L243)
- 计划任务状态查询命令：[运行提示](file://src/daemon/runtime-hints.ts#L26-L28)
- 安装脚本入口与参数：[PowerShell 安装脚本](file://scripts/install.ps1#L5-L12)