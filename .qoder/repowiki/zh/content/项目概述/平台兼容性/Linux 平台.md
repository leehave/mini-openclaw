# Linux 平台

<cite>
**本文引用的文件**
- [docs/platforms/linux.md](file://docs/platforms/linux.md)
- [scripts/install.sh](file://scripts/install.sh)
- [scripts/setup-auth-system.sh](file://scripts/setup-auth-system.sh)
- [scripts/systemd/openclaw-auth-monitor.service](file://scripts/systemd/openclaw-auth-monitor.service)
- [scripts/systemd/openclaw-auth-monitor.timer](file://scripts/systemd/openclaw-auth-monitor.timer)
- [scripts/auth-monitor.sh](file://scripts/auth-monitor.sh)
- [src/daemon/systemd.ts](file://src/daemon/systemd.ts)
- [src/daemon/systemd-linger.ts](file://src/daemon/systemd-linger.ts)
- [src/commands/onboard-helpers.ts](file://src/commands/onboard-helpers.ts)
- [src/commands/doctor-platform-notes.ts](file://src/commands/doctor-platform-notes.ts)
- [src/browser/chrome.executables.ts](file://src/browser/chrome.executables.ts)
</cite>

## 目录
1. [简介](#简介)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [组件详解](#组件详解)
6. [依赖关系分析](#依赖关系分析)
7. [性能考量](#性能考量)
8. [故障排除指南](#故障排除指南)
9. [结论](#结论)
10. [附录](#附录)

## 简介
本章节面向在 Linux 平台上部署与运行本项目的用户，提供兼容性说明、安装流程、服务配置、系统集成（含 systemd 用户服务）、权限与安全设置、性能优化建议以及故障排除指引。文档同时覆盖与桌面环境的集成与多用户支持机制。

## 项目结构
围绕 Linux 平台的关键目录与文件包括：
- 文档：平台说明与快速入门
- 安装脚本：自动检测发行版、安装 Node、构建工具与包管理器
- systemd 认证监控：定时任务与用户服务单元
- 运行时守护与集成：systemd 用户服务、linger 支持、浏览器打开命令检测

```mermaid
graph TB
subgraph "文档与说明"
LDoc["docs/platforms/linux.md"]
end
subgraph "安装与系统要求"
Inst["scripts/install.sh"]
end
subgraph "认证与系统服务"
SetupAuth["scripts/setup-auth-system.sh"]
Svc["scripts/systemd/openclaw-auth-monitor.service"]
Timer["scripts/systemd/openclaw-auth-monitor.timer"]
Mon["scripts/auth-monitor.sh"]
end
subgraph "运行时集成"
Sys["src/daemon/systemd.ts"]
Ling["src/daemon/systemd-linger.ts"]
Onboard["src/commands/onboard-helpers.ts"]
Doctor["src/commands/doctor-platform-notes.ts"]
Chrome["src/browser/chrome.executables.ts"]
end
LDoc --> Inst
Inst --> Sys
SetupAuth --> Svc
SetupAuth --> Timer
Svc --> Mon
Timer --> Mon
Sys --> Ling
Onboard --> Chrome
Doctor --> Sys
```

**图表来源**
- [docs/platforms/linux.md](file://docs/platforms/linux.md#L1-L95)
- [scripts/install.sh](file://scripts/install.sh#L544-L620)
- [scripts/setup-auth-system.sh](file://scripts/setup-auth-system.sh#L64-L80)
- [scripts/systemd/openclaw-auth-monitor.service](file://scripts/systemd/openclaw-auth-monitor.service#L1-L15)
- [scripts/systemd/openclaw-auth-monitor.timer](file://scripts/systemd/openclaw-auth-monitor.timer)
- [scripts/auth-monitor.sh](file://scripts/auth-monitor.sh#L1-L90)
- [src/daemon/systemd.ts](file://src/daemon/systemd.ts#L349-L431)
- [src/daemon/systemd-linger.ts](file://src/daemon/systemd-linger.ts#L1-L73)
- [src/commands/onboard-helpers.ts](file://src/commands/onboard-helpers.ts#L174-L203)
- [src/commands/doctor-platform-notes.ts](file://src/commands/doctor-platform-notes.ts#L188-L221)
- [src/browser/chrome.executables.ts](file://src/browser/chrome.executables.ts#L309-L337)

**章节来源**
- [docs/platforms/linux.md](file://docs/platforms/linux.md#L1-L95)
- [scripts/install.sh](file://scripts/install.sh#L544-L620)

## 核心组件
- Linux 平台支持与推荐运行时：Node 22+，不推荐 Bun（特定通道存在已知问题）。
- 安装脚本对主流发行版包管理器进行识别与自动安装构建工具。
- systemd 用户服务与定时任务用于认证状态监控与通知。
- 运行时守护能力：systemd 用户服务可用性检测、机器用户作用域回退、linger 支持。
- 桌面集成：Linux 下通过 xdg-open 打开浏览器；WSL 环境下优先使用 wslview。
- 性能优化：编译缓存路径、自重生控制等环境变量建议。

**章节来源**
- [docs/platforms/linux.md](file://docs/platforms/linux.md#L11-L14)
- [scripts/install.sh](file://scripts/install.sh#L568-L620)
- [src/daemon/systemd.ts](file://src/daemon/systemd.ts#L387-L431)
- [src/daemon/systemd-linger.ts](file://src/daemon/systemd-linger.ts#L21-L73)
- [src/commands/onboard-helpers.ts](file://src/commands/onboard-helpers.ts#L174-L203)
- [src/commands/doctor-platform-notes.ts](file://src/commands/doctor-platform-notes.ts#L188-L221)

## 架构总览
Linux 平台的运行与集成由以下模块协同完成：
- 安装与前置条件：Node、构建工具、包管理器
- 系统服务：systemd 用户服务与定时器
- 认证监控：周期性检查、通知渠道
- 运行时守护：systemd 可用性检测、用户作用域、linger
- 桌面集成：浏览器打开命令检测与桌面文件解析
- 性能优化：启动参数与环境变量建议

```mermaid
graph TB
A["用户/运维"] --> B["安装脚本<br/>scripts/install.sh"]
B --> C["Node 与构建工具"]
A --> D["systemd 用户服务<br/>openclaw-auth-monitor.service"]
A --> E["systemd 定时器<br/>openclaw-auth-monitor.timer"]
E --> F["认证监控脚本<br/>scripts/auth-monitor.sh"]
F --> G["通知渠道<br/>OpenClaw/ntfy"]
A --> H["运行时守护<br/>src/daemon/systemd.ts"]
H --> I["linger 支持<br/>src/daemon/systemd-linger.ts"]
A --> J["桌面集成<br/>src/commands/onboard-helpers.ts<br/>src/browser/chrome.executables.ts"]
A --> K["性能优化建议<br/>src/commands/doctor-platform-notes.ts"]
```

**图表来源**
- [scripts/install.sh](file://scripts/install.sh#L568-L620)
- [scripts/systemd/openclaw-auth-monitor.service](file://scripts/systemd/openclaw-auth-monitor.service#L1-L15)
- [scripts/systemd/openclaw-auth-monitor.timer](file://scripts/systemd/openclaw-auth-monitor.timer)
- [scripts/auth-monitor.sh](file://scripts/auth-monitor.sh#L1-L90)
- [src/daemon/systemd.ts](file://src/daemon/systemd.ts#L387-L431)
- [src/daemon/systemd-linger.ts](file://src/daemon/systemd-linger.ts#L21-L73)
- [src/commands/onboard-helpers.ts](file://src/commands/onboard-helpers.ts#L174-L203)
- [src/browser/chrome.executables.ts](file://src/browser/chrome.executables.ts#L309-L337)
- [src/commands/doctor-platform-notes.ts](file://src/commands/doctor-platform-notes.ts#L188-L221)

## 组件详解

### Linux 发行版与系统要求
- 推荐运行时：Node.js 22+（最小版本在安装脚本中定义）
- 自动安装构建工具：apt（Debian/Ubuntu）、pacman（Arch 系）、dnf/yum（RHEL/Fedora）、apk（Alpine）
- 包管理器检测：根据 /etc/os-release 或包管理器命令判断发行版家族
- 权限与 sudo：需要管理员权限以安装系统级依赖；脚本会提示输入密码或检测免密 sudo

**章节来源**
- [scripts/install.sh](file://scripts/install.sh#L19-L21)
- [scripts/install.sh](file://scripts/install.sh#L568-L620)
- [scripts/install.sh](file://scripts/install.sh#L1488-L1532)

### 安装方法与更新
- 在线安装：通过 curl 获取安装脚本并执行，自动检测终端与 UI 工具 gum
- 安装计划：显示 OS、安装方式、版本、是否启用 Beta 渠道等
- 失败诊断：记录 npm 日志、提取错误码与系统调用信息，必要时自动安装构建工具后重试
- 更新与卸载：遵循项目文档中的更新与卸载流程

**章节来源**
- [scripts/install.sh](file://scripts/install.sh#L350-L385)
- [scripts/install.sh](file://scripts/install.sh#L743-L782)
- [scripts/install.sh](file://scripts/install.sh#L784-L804)

### systemd 用户服务与定时任务
- 默认安装：systemd 用户服务（适合单用户桌面/工作站），也可选择系统服务（共享或常驻服务器）
- 单元示例：包含 After/Wants 网络目标、重启策略与重启间隔
- 定时器：每 30 分钟检查认证状态，支持 ntfy 与手机通知
- 安装与启用：通过 setup-auth-system 脚本复制服务文件、重载 daemon、启用并启动定时器

```mermaid
sequenceDiagram
participant U as "用户"
participant S as "setup-auth-system.sh"
participant T as "systemd 定时器"
participant SVC as "openclaw-auth-monitor.service"
participant M as "auth-monitor.sh"
U->>S : 运行安装脚本
S->>S : 写入环境变量(可选)
S->>T : 复制并启用定时器
T-->>SVC : 触发执行
SVC->>M : 执行认证检查
M-->>U : 通过 OpenClaw/ntfy 发送通知
```

**图表来源**
- [scripts/setup-auth-system.sh](file://scripts/setup-auth-system.sh#L64-L80)
- [scripts/systemd/openclaw-auth-monitor.service](file://scripts/systemd/openclaw-auth-monitor.service#L1-L15)
- [scripts/systemd/openclaw-auth-monitor.timer](file://scripts/systemd/openclaw-auth-monitor.timer)
- [scripts/auth-monitor.sh](file://scripts/auth-monitor.sh#L1-L90)

**章节来源**
- [docs/platforms/linux.md](file://docs/platforms/linux.md#L65-L95)
- [scripts/setup-auth-system.sh](file://scripts/setup-auth-system.sh#L64-L80)
- [scripts/systemd/openclaw-auth-monitor.service](file://scripts/systemd/openclaw-auth-monitor.service#L1-L15)
- [scripts/auth-monitor.sh](file://scripts/auth-monitor.sh#L1-L90)

### 运行时守护与权限配置
- systemd 可用性检测：优先使用 --user 命令，失败时尝试基于用户的作用域回退
- 用户作用域回退：当无法连接到用户作用域总线时，按用户解析并使用 --machine 用户@ 形式
- linger 支持：允许用户会话在无登录状态下保持运行，便于后台服务长期可用
- 权限与 sudo：非 root 场景下需要 sudo；WSL 环境下需启用 systemd

```mermaid
flowchart TD
Start(["开始"]) --> CheckUser["检测当前用户/作用域"]
CheckUser --> TryDirect["尝试 systemctl --user ..."]
TryDirect --> DirectOK{"成功?"}
DirectOK --> |是| Done(["完成"])
DirectOK --> |否| Detail["解析错误详情"]
Detail --> Fallback{"需要机器用户作用域回退?"}
Fallback --> |是| Machine["使用 --machine 用户@ --user ..."]
Fallback --> |否| Error["抛出错误/提示"]
Machine --> Done
Error --> Done
```

**图表来源**
- [src/daemon/systemd.ts](file://src/daemon/systemd.ts#L387-L431)
- [src/daemon/systemd.ts](file://src/daemon/systemd.ts#L349-L375)
- [src/daemon/systemd-linger.ts](file://src/daemon/systemd-linger.ts#L21-L73)

**章节来源**
- [src/daemon/systemd.ts](file://src/daemon/systemd.ts#L349-L431)
- [src/daemon/systemd-linger.ts](file://src/daemon/systemd-linger.ts#L21-L73)

### 安全设置与审计
- systemd 单元审计：建议包含 network-online.target 的 After/Wants，重启间隔建议为 5 秒
- 认证监控：定期检查 Claude Code 凭据有效期，过期前预警，避免服务不可用
- 通知渠道：支持通过 OpenClaw 消息与 ntfy.sh 推送，避免频繁重复通知

**章节来源**
- [src/daemon/service-audit.ts](file://src/daemon/service-audit.ts#L124-L161)
- [scripts/auth-monitor.sh](file://scripts/auth-monitor.sh#L1-L90)

### 与桌面环境的集成与多用户支持
- 浏览器打开命令：Linux 使用 xdg-open；WSL 使用 wslview；若缺失则引导用户安装
- 桌面文件解析：在常见位置查找 .desktop 文件并解析 Exec 行，辅助浏览器定位
- 多用户支持：通过 loginctl 查询/设置 linger，实现不同用户会话下的长期运行

```mermaid
sequenceDiagram
participant U as "用户"
participant O as "onboard-helpers.ts"
participant X as "xdg-open"
participant W as "wslview"
participant L as "loginctl"
U->>O : 请求打开默认浏览器
O->>O : 检测平台(Linux/WSL)
alt Linux 且有显示
O->>X : 检测 xdg-open
X-->>O : 存在则返回
else WSL
O->>W : 检测 wslview
W-->>O : 存在则返回
else 缺失
O-->>U : 返回不支持原因
end
U->>L : 需要长期运行
L-->>U : 查询/设置 linger
```

**图表来源**
- [src/commands/onboard-helpers.ts](file://src/commands/onboard-helpers.ts#L174-L203)
- [src/browser/chrome.executables.ts](file://src/browser/chrome.executables.ts#L309-L337)
- [src/daemon/systemd-linger.ts](file://src/daemon/systemd-linger.ts#L21-L73)

**章节来源**
- [src/commands/onboard-helpers.ts](file://src/commands/onboard-helpers.ts#L174-L203)
- [src/browser/chrome.executables.ts](file://src/browser/chrome.executables.ts#L309-L337)
- [src/daemon/systemd-linger.ts](file://src/daemon/systemd-linger.ts#L21-L73)

## 依赖关系分析
- 安装脚本依赖包管理器与网络下载器，自动处理构建工具安装
- systemd 集成依赖用户作用域与 loginctl，支持机器用户作用域回退
- 认证监控依赖定时器与通知渠道，确保服务可用性
- 桌面集成依赖 xdg-open/wslview 与 .desktop 文件解析

```mermaid
graph LR
Inst["install.sh"] --> Build["构建工具(Apt/Pacman/Dnf/Yum/Alpine)"]
Inst --> Node["Node 22+"]
Sys["systemd.ts"] --> Scope["用户作用域/机器作用域"]
Sys --> Ling["systemd-linger.ts"]
Setup["setup-auth-system.sh"] --> Svc["openclaw-auth-monitor.service"]
Setup --> Tmr["openclaw-auth-monitor.timer"]
Svc --> Mon["auth-monitor.sh"]
Onboard["onboard-helpers.ts"] --> XDG["xdg-open/wslview"]
Chrome["chrome.executables.ts"] --> Desktop[".desktop 解析"]
```

**图表来源**
- [scripts/install.sh](file://scripts/install.sh#L568-L620)
- [src/daemon/systemd.ts](file://src/daemon/systemd.ts#L387-L431)
- [src/daemon/systemd-linger.ts](file://src/daemon/systemd-linger.ts#L21-L73)
- [scripts/setup-auth-system.sh](file://scripts/setup-auth-system.sh#L64-L80)
- [scripts/systemd/openclaw-auth-monitor.service](file://scripts/systemd/openclaw-auth-monitor.service#L1-L15)
- [scripts/systemd/openclaw-auth-monitor.timer](file://scripts/systemd/openclaw-auth-monitor.timer)
- [scripts/auth-monitor.sh](file://scripts/auth-monitor.sh#L1-L90)
- [src/commands/onboard-helpers.ts](file://src/commands/onboard-helpers.ts#L174-L203)
- [src/browser/chrome.executables.ts](file://src/browser/chrome.executables.ts#L309-L337)

**章节来源**
- [scripts/install.sh](file://scripts/install.sh#L568-L620)
- [src/daemon/systemd.ts](file://src/daemon/systemd.ts#L387-L431)
- [src/daemon/systemd-linger.ts](file://src/daemon/systemd-linger.ts#L21-L73)
- [scripts/setup-auth-system.sh](file://scripts/setup-auth-system.sh#L64-L80)
- [scripts/systemd/openclaw-auth-monitor.service](file://scripts/systemd/openclaw-auth-monitor.service#L1-L15)
- [scripts/systemd/openclaw-auth-monitor.timer](file://scripts/systemd/openclaw-auth-monitor.timer)
- [scripts/auth-monitor.sh](file://scripts/auth-monitor.sh#L1-L90)
- [src/commands/onboard-helpers.ts](file://src/commands/onboard-helpers.ts#L174-L203)
- [src/browser/chrome.executables.ts](file://src/browser/chrome.executables.ts#L309-L337)

## 性能考量
- 启动优化建议：
  - 将 Node 编译缓存置于持久化路径（如 /var/tmp），避免重启丢失
  - 设置 NO_RESPAWN=1，减少自重生带来的额外启动开销
  - 如确需禁用编译缓存，可显式设置相应变量
- 低功耗/小主机场景：结合上述环境变量，提升启动速度与稳定性
- 测试负载感知：在非 Windows 平台可根据系统负载动态调整并发度

**章节来源**
- [src/commands/doctor-platform-notes.ts](file://src/commands/doctor-platform-notes.ts#L188-L221)

## 故障排除指南
- systemd 用户服务不可用：
  - 若提示“systemd 用户服务不可用”，请确认已启用 systemd，并在 WSL2 中于 /etc/wsl.conf 添加 [boot] systemd=true，然后重启分发版
  - 在容器环境中，建议直接以前台方式运行网关而非后台守护
- 作用域连接失败：
  - 当出现“无法连接到总线”或相关环境变量缺失时，系统会尝试基于用户的作用域回退；若仍失败，请检查用户会话与 XDG_RUNTIME_DIR
- sudo 权限不足：
  - 安装系统依赖时需要管理员权限；若未配置免密 sudo，脚本会提示输入密码
- 认证过期：
  - 认证监控脚本会在到期前预警；过期后会发送紧急通知，建议通过移动设备快速重新认证

**章节来源**
- [src/daemon/systemd-hints.test.ts](file://src/daemon/systemd-hints.test.ts#L18-L33)
- [src/daemon/systemd.ts](file://src/daemon/systemd.ts#L377-L385)
- [scripts/install.sh](file://scripts/install.sh#L1515-L1532)
- [scripts/auth-monitor.sh](file://scripts/auth-monitor.sh#L68-L89)

## 结论
Linux 平台提供了完整的安装、服务与桌面集成功能。通过安装脚本与 systemd 用户服务，用户可在单机桌面或服务器上稳定运行本项目；借助认证监控与通知机制，保障长期可用性；在性能方面，合理的环境变量与缓存策略可显著降低启动成本。遇到问题时，可依据本文提供的排错步骤与建议进行修复。

## 附录
- 快速入门路径（VPS）：安装 Node 22+、全局安装 openclaw、安装守护进程、SSH 端口转发、浏览器访问
- 守护进程安装命令：openclaw onboard --install-daemon 或 openclaw gateway install
- 修复与迁移：openclaw doctor
- systemd 用户服务示例与启用命令：见平台文档

**章节来源**
- [docs/platforms/linux.md](file://docs/platforms/linux.md#L16-L95)