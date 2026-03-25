# Linux 平台支持

<cite>
**本文引用的文件**
- [docs/platforms/linux.md](file://docs/platforms/linux.md)
- [scripts/systemd/openclaw-auth-monitor.service](file://scripts/systemd/openclaw-auth-monitor.service)
- [scripts/systemd/openclaw-auth-monitor.timer](file://scripts/systemd/openclaw-auth-monitor.timer)
- [Dockerfile](file://Dockerfile)
- [docker-compose.yml](file://docker-compose.yml)
- [scripts/install.sh](file://scripts/install.sh)
- [setup-podman.sh](file://setup-podman.sh)
- [scripts/auth-monitor.sh](file://scripts/auth-monitor.sh)
- [src/daemon/systemd.ts](file://src/daemon/systemd.ts)
- [src/daemon/systemd-linger.ts](file://src/daemon/systemd-linger.ts)
- [src/commands/systemd-linger.ts](file://src/commands/systemd-linger.ts)
- [scripts/podman/openclaw.container.in](file://scripts/podman/openclaw.container.in)
- [src/agents/sandbox/validate-sandbox-security.ts](file://src/agents/sandbox/validate-sandbox-security.ts)
- [src/agents/sandbox/docker.ts](file://src/agents/sandbox/docker.ts)
- [src/agents/sandbox-create-args.test.ts](file://src/agents/sandbox-create-args.test.ts)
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
本文件面向在 Linux 平台上部署与运行 OpenClaw 的用户与运维人员，覆盖系统要求、依赖安装、服务配置、权限与进程管理、系统集成（systemd）、容器化部署（Docker/Podman）、安全模型与沙箱机制、性能优化与故障排除等内容。Linux 平台以 Node 为推荐运行时；同时提供 systemd 用户服务与定时任务、Docker/Podman 容器化部署方案，并内置沙箱隔离能力。

## 项目结构
围绕 Linux 支持的关键目录与文件：
- 文档与平台说明：docs/platforms/linux.md
- systemd 服务与定时器：scripts/systemd/*.service, scripts/systemd/*.timer
- 容器镜像与编排：Dockerfile, docker-compose.yml
- 安装脚本：scripts/install.sh
- Podman 一键安装：setup-podman.sh 及模板 openclaw.container.in
- 认证监控脚本：scripts/auth-monitor.sh
- 系统集成与权限：src/daemon/systemd.ts, src/daemon/systemd-linger.ts, src/commands/systemd-linger.ts
- 沙箱安全策略：src/agents/sandbox/*.ts

```mermaid
graph TB
subgraph "Linux 平台支持"
DOC["平台文档<br/>docs/platforms/linux.md"]
INST["安装脚本<br/>scripts/install.sh"]
SYS["systemd 用户服务<br/>scripts/systemd/*.service"]
TIMER["systemd 定时器<br/>scripts/systemd/*.timer"]
AUTHMON["认证监控脚本<br/>scripts/auth-monitor.sh"]
PODMAN["Podman 一键安装<br/>setup-podman.sh"]
QUADLET["Quadlet 模板<br/>scripts/podman/openclaw.container.in"]
DOCK["Dockerfile<br/>Dockerfile"]
COMPOSE["Compose 编排<br/>docker-compose.yml"]
SANDBOX["沙箱安全策略<br/>src/agents/sandbox/*.ts"]
SDTS["systemd 集成<br/>src/daemon/systemd.ts"]
LINGER["Lingering 管理<br/>src/daemon/systemd-linger.ts<br/>src/commands/systemd-linger.ts"]
end
DOC --> INST
INST --> SYS
SYS --> TIMER
TIMER --> AUTHMON
PODMAN --> QUADLET
DOCK --> COMPOSE
SANDBOX --> DOCK
SDTS --> SYS
LINGER --> SDTS
```

**图表来源**
- [docs/platforms/linux.md](file://docs/platforms/linux.md#L1-L95)
- [scripts/systemd/openclaw-auth-monitor.service](file://scripts/systemd/openclaw-auth-monitor.service#L1-L15)
- [scripts/systemd/openclaw-auth-monitor.timer](file://scripts/systemd/openclaw-auth-monitor.timer#L1-L11)
- [Dockerfile](file://Dockerfile#L1-L231)
- [docker-compose.yml](file://docker-compose.yml#L1-L77)
- [scripts/install.sh](file://scripts/install.sh#L1-L800)
- [setup-podman.sh](file://setup-podman.sh#L1-L313)
- [scripts/podman/openclaw.container.in](file://scripts/podman/openclaw.container.in#L1-L29)
- [scripts/auth-monitor.sh](file://scripts/auth-monitor.sh#L1-L90)
- [src/daemon/systemd.ts](file://src/daemon/systemd.ts#L349-L473)
- [src/daemon/systemd-linger.ts](file://src/daemon/systemd-linger.ts#L46-L73)
- [src/commands/systemd-linger.ts](file://src/commands/systemd-linger.ts#L92-L121)
- [src/agents/sandbox/validate-sandbox-security.ts](file://src/agents/sandbox/validate-sandbox-security.ts#L272-L343)

**章节来源**
- [docs/platforms/linux.md](file://docs/platforms/linux.md#L1-L95)
- [scripts/systemd/openclaw-auth-monitor.service](file://scripts/systemd/openclaw-auth-monitor.service#L1-L15)
- [scripts/systemd/openclaw-auth-monitor.timer](file://scripts/systemd/openclaw-auth-monitor.timer#L1-L11)
- [Dockerfile](file://Dockerfile#L1-L231)
- [docker-compose.yml](file://docker-compose.yml#L1-L77)
- [scripts/install.sh](file://scripts/install.sh#L1-L800)
- [setup-podman.sh](file://setup-podman.sh#L1-L313)
- [scripts/podman/openclaw.container.in](file://scripts/podman/openclaw.container.in#L1-L29)
- [scripts/auth-monitor.sh](file://scripts/auth-monitor.sh#L1-L90)
- [src/daemon/systemd.ts](file://src/daemon/systemd.ts#L349-L473)
- [src/daemon/systemd-linger.ts](file://src/daemon/systemd-linger.ts#L46-L73)
- [src/commands/systemd-linger.ts](file://src/commands/systemd-linger.ts#L92-L121)
- [src/agents/sandbox/validate-sandbox-security.ts](file://src/agents/sandbox/validate-sandbox-security.ts#L272-L343)

## 核心组件
- 系统要求与运行时
  - 推荐使用 Node 22+ 运行 OpenClaw；Bun 不推荐用于网关（存在 WhatsApp/Telegram 兼容性问题）。
- 服务安装与控制
  - 默认安装 systemd 用户服务；如需共享或常驻服务器，可改用系统服务。
  - 提供 CLI 命令安装与修复工具（doctor）。
- 容器化部署
  - Dockerfile 多阶段构建，支持 slim 变体与扩展依赖选择；内置健康检查端点。
  - docker-compose.yml 提供网关与 CLI 服务编排，支持沙箱相关挂载与环境变量。
  - Podman 一键安装脚本，支持 rootless 运行与 systemd Quadlet。
- 权限与进程管理
  - systemd 用户服务与 Lingering 支持非交互登录场景；自动检测并回退到机器作用域。
  - 容器默认以非 root 用户运行，降低逃逸风险。
- 安全与沙箱
  - 沙箱安全校验：禁止 host 网络模式、禁止加入其他容器网络命名空间、禁用已知弱化安全的 seccomp/AppArmor 配置。
  - Docker 沙箱参数：只读根文件系统、tmpfs、capDrop、资源限制、DNS/extraHosts 等。
- 认证与运维
  - 认证过期监控脚本与 systemd 定时器，支持通过 OpenClaw 或 ntfy.sh 发送告警。
  - 安装脚本自动识别包管理器并安装原生构建工具，提升 npm 安装成功率。

**章节来源**
- [docs/platforms/linux.md](file://docs/platforms/linux.md#L11-L95)
- [Dockerfile](file://Dockerfile#L1-L231)
- [docker-compose.yml](file://docker-compose.yml#L1-L77)
- [scripts/install.sh](file://scripts/install.sh#L544-L620)
- [src/daemon/systemd.ts](file://src/daemon/systemd.ts#L349-L473)
- [src/daemon/systemd-linger.ts](file://src/daemon/systemd-linger.ts#L46-L73)
- [src/commands/systemd-linger.ts](file://src/commands/systemd-linger.ts#L92-L121)
- [scripts/systemd/openclaw-auth-monitor.service](file://scripts/systemd/openclaw-auth-monitor.service#L1-L15)
- [scripts/systemd/openclaw-auth-monitor.timer](file://scripts/systemd/openclaw-auth-monitor.timer#L1-L11)
- [scripts/auth-monitor.sh](file://scripts/auth-monitor.sh#L1-L90)
- [src/agents/sandbox/validate-sandbox-security.ts](file://src/agents/sandbox/validate-sandbox-security.ts#L272-L343)
- [src/agents/sandbox/docker.ts](file://src/agents/sandbox/docker.ts#L315-L341)

## 架构总览
下图展示 Linux 平台上的典型部署形态：本地 Node 运行、systemd 用户服务、Docker/Podman 容器化以及沙箱隔离。

```mermaid
graph TB
subgraph "主机"
U["用户账户"]
SD["systemd 用户作用域"]
LG["Lingering 启用"]
end
subgraph "OpenClaw 运行时"
GW["网关进程<br/>Node 22+"]
CLI["CLI 工具"]
SB["沙箱容器<br/>Docker/Podman"]
end
subgraph "外部集成"
BR["浏览器/客户端"]
NT["通知通道<br/>OpenClaw/ntfy.sh"]
DC["Docker/Podman 守护进程"]
end
U --> SD --> GW
SD --> LG
GW <- --> CLI
GW --> SB
SB --> DC
GW --> BR
GW --> NT
```

**图表来源**
- [docs/platforms/linux.md](file://docs/platforms/linux.md#L65-L95)
- [Dockerfile](file://Dockerfile#L205-L231)
- [docker-compose.yml](file://docker-compose.yml#L1-L77)
- [src/daemon/systemd.ts](file://src/daemon/systemd.ts#L349-L473)
- [src/daemon/systemd-linger.ts](file://src/daemon/systemd-linger.ts#L46-L73)
- [scripts/auth-monitor.sh](file://scripts/auth-monitor.sh#L1-L90)

## 详细组件分析

### systemd 用户服务与 Lingering
- 自动检测用户作用域 bus 连接失败时回退到机器作用域；优先使用调用用户的 scope。
- 若未启用 Lingering，可能导致 rootless 容器或用户服务在无交互登录时无法启动。
- CLI 提供非交互模式确保 Lingering 状态满足要求。

```mermaid
sequenceDiagram
participant User as "用户"
participant CLI as "CLI 命令"
participant SD as "systemd 用户作用域"
participant LG as "Lingering 管理"
User->>CLI : 调用安装/启动命令
CLI->>SD : 检查 systemctl --user 可用性
alt 连接失败
SD->>SD : 回退到 --machine 用户作用域
end
CLI->>LG : 非交互检查并启用 Lingering
LG-->>CLI : 返回状态
CLI-->>User : 输出结果
```

**图表来源**
- [src/daemon/systemd.ts](file://src/daemon/systemd.ts#L387-L417)
- [src/daemon/systemd.ts](file://src/daemon/systemd.ts#L419-L449)
- [src/commands/systemd-linger.ts](file://src/commands/systemd-linger.ts#L92-L121)
- [src/daemon/systemd-linger.ts](file://src/daemon/systemd-linger.ts#L46-L73)

**章节来源**
- [src/daemon/systemd.ts](file://src/daemon/systemd.ts#L349-L473)
- [src/commands/systemd-linger.ts](file://src/commands/systemd-linger.ts#L92-L121)
- [src/daemon/systemd-linger.ts](file://src/daemon/systemd-linger.ts#L46-L73)

### 认证过期监控与告警
- systemd 定时器每 30 分钟触发一次监控脚本。
- 脚本读取 Claude 凭据，计算剩余时间并在阈值内发送通知（OpenClaw/ntfy.sh），并记录状态避免频繁告警。

```mermaid
flowchart TD
Start(["定时器触发"]) --> ReadCfg["读取配置与凭据"]
ReadCfg --> Calc["计算剩余时间"]
Calc --> Expired{"是否已过期?"}
Expired --> |是| NotifyUrgent["发送紧急告警"]
Expired --> |否| NearExpire{"是否小于预警阈值?"}
NearExpire --> |是| NotifyHigh["发送高优告警"]
NearExpire --> |否| Ok["输出正常状态"]
NotifyUrgent --> End(["结束"])
NotifyHigh --> End
Ok --> End
```

**图表来源**
- [scripts/systemd/openclaw-auth-monitor.timer](file://scripts/systemd/openclaw-auth-monitor.timer#L1-L11)
- [scripts/auth-monitor.sh](file://scripts/auth-monitor.sh#L1-L90)

**章节来源**
- [scripts/systemd/openclaw-auth-monitor.service](file://scripts/systemd/openclaw-auth-monitor.service#L1-L15)
- [scripts/systemd/openclaw-auth-monitor.timer](file://scripts/systemd/openclaw-auth-monitor.timer#L1-L11)
- [scripts/auth-monitor.sh](file://scripts/auth-monitor.sh#L1-L90)

### Docker 容器化部署
- 多阶段构建：提取扩展依赖清单、构建产物、裁剪开发依赖、最终运行时镜像。
- 运行时特性：安装必要系统工具、非 root 用户执行、健康检查端点、可选安装浏览器与 Docker CLI。
- Compose 编排：网关与 CLI 服务、卷挂载、端口映射、健康检查、沙箱相关环境变量与挂载开关。

```mermaid
sequenceDiagram
participant Dev as "开发者"
participant DF as "Dockerfile"
participant IMG as "镜像仓库"
participant DC as "docker-compose"
participant GW as "网关容器"
participant CLI as "CLI 容器"
Dev->>DF : 触发构建可带构建参数
DF-->>IMG : 产出运行时镜像
Dev->>DC : 启动编排
DC->>GW : 创建并启动
DC->>CLI : 创建并启动
GW-->>Dev : 暴露健康检查端点
```

**图表来源**
- [Dockerfile](file://Dockerfile#L1-L231)
- [docker-compose.yml](file://docker-compose.yml#L1-L77)

**章节来源**
- [Dockerfile](file://Dockerfile#L1-L231)
- [docker-compose.yml](file://docker-compose.yml#L1-L77)

### Podman 一键安装与 Quadlet
- 一键脚本创建专用用户、生成令牌、构建镜像并加载到目标用户存储、复制启动脚本。
- 可选安装 systemd Quadlet，实现 rootless Podman 容器作为用户服务运行。
- Quadlet 模板设置用户命名空间、卷挂载、环境文件、端口发布与执行命令。

```mermaid
flowchart TD
Prep["准备阶段<br/>检测依赖/权限"] --> CreateUser["创建 openclaw 用户"]
CreateUser --> Env["生成令牌与配置"]
Env --> Build["构建镜像并保存/加载"]
Build --> CopyScript["复制启动脚本"]
CopyScript --> Quadlet{"是否安装 Quadlet?"}
Quadlet --> |是| InstallQ["写入 Quadlet 并启用服务"]
Quadlet --> |否| Manual["手动启动容器"]
InstallQ --> Done(["完成"])
Manual --> Done
```

**图表来源**
- [setup-podman.sh](file://setup-podman.sh#L1-L313)
- [scripts/podman/openclaw.container.in](file://scripts/podman/openclaw.container.in#L1-L29)

**章节来源**
- [setup-podman.sh](file://setup-podman.sh#L1-L313)
- [scripts/podman/openclaw.container.in](file://scripts/podman/openclaw.container.in#L1-L29)

### 沙箱安全模型与策略
- 绑定挂载安全：对源路径进行规范化与同源祖先解析，强制白名单根目录策略。
- 网络模式限制：默认禁止 host 与容器命名空间加入，防止绕过网络隔离。
- 安全配置限制：禁用已知弱化安全的 seccomp/AppArmor 配置，要求自定义或省略。
- Docker 沙箱参数：只读根、tmpfs、capDrop、资源限制、DNS/hosts 等，确保最小权限与隔离。

```mermaid
flowchart TD
Start(["进入沙箱创建"]) --> Validate["运行时安全校验"]
Validate --> Bind["绑定挂载策略校验"]
Validate --> Net["网络模式校验"]
Validate --> Sec["安全配置校验"]
Bind --> Args["生成创建参数"]
Net --> Args
Sec --> Args
Args --> Create["创建容器"]
Create --> End(["完成"])
```

**图表来源**
- [src/agents/sandbox/validate-sandbox-security.ts](file://src/agents/sandbox/validate-sandbox-security.ts#L272-L343)
- [src/agents/sandbox/docker.ts](file://src/agents/sandbox/docker.ts#L315-L341)
- [src/agents/sandbox-create-args.test.ts](file://src/agents/sandbox-create-args.test.ts#L40-L72)

**章节来源**
- [src/agents/sandbox/validate-sandbox-security.ts](file://src/agents/sandbox/validate-sandbox-security.ts#L272-L343)
- [src/agents/sandbox/docker.ts](file://src/agents/sandbox/docker.ts#L315-L341)
- [src/agents/sandbox-create-args.test.ts](file://src/agents/sandbox-create-args.test.ts#L40-L72)

## 依赖关系分析
- 安装脚本对 Linux 发行版包管理器的适配：apt/pacman/dnf/yum/apk，自动安装构建工具链。
- systemd 集成对用户作用域 bus 的依赖，失败时回退到机器作用域。
- 容器化部署依赖 Docker/Podman 守护进程，Compose/Quadlet 用于编排与持久化。

```mermaid
graph LR
INST["安装脚本"] --> PKG["包管理器<br/>apt/pacman/dnf/yum/apk"]
INST --> NPM["npm 安装"]
SD["systemd 集成"] --> BUS["用户作用域 bus"]
SD --> MACHINE["机器作用域回退"]
DOCK["Docker/Podman"] --> GW["网关容器"]
COMPOSE["Compose/Quadlet"] --> GW
```

**图表来源**
- [scripts/install.sh](file://scripts/install.sh#L568-L620)
- [src/daemon/systemd.ts](file://src/daemon/systemd.ts#L377-L417)
- [Dockerfile](file://Dockerfile#L205-L231)
- [docker-compose.yml](file://docker-compose.yml#L1-L77)

**章节来源**
- [scripts/install.sh](file://scripts/install.sh#L568-L620)
- [src/daemon/systemd.ts](file://src/daemon/systemd.ts#L377-L417)
- [Dockerfile](file://Dockerfile#L205-L231)
- [docker-compose.yml](file://docker-compose.yml#L1-L77)

## 性能考虑
- 容器镜像
  - 使用 slim 变体减少镜像体积与攻击面；按需安装系统依赖与浏览器。
  - 通过缓存 apt 与 pnpm store 降低构建时间。
- 进程与资源
  - systemd 用户服务配合 Lingering，保证非交互场景稳定运行。
  - 沙箱容器设置 CPU/内存/ulimit 等资源限制，避免资源争用。
- I/O 与网络
  - 仅暴露必要端口；Compose 中的健康检查与探针减少无效重试。
  - 沙箱 DNS 与 hosts 配置优化网络访问。

**章节来源**
- [Dockerfile](file://Dockerfile#L120-L171)
- [docker-compose.yml](file://docker-compose.yml#L38-L49)
- [src/agents/sandbox-create-args.test.ts](file://src/agents/sandbox-create-args.test.ts#L40-L72)
- [src/daemon/systemd-linger.ts](file://src/daemon/systemd-linger.ts#L46-L73)

## 故障排除指南
- systemd 用户服务不可用
  - 症状：systemctl --user 不可用或连接失败。
  - 处理：确认安装了 systemd 并启用 Lingering；必要时回退到机器作用域。
- 认证过期告警频繁
  - 症状：短时间内重复告警。
  - 处理：检查状态文件与最小间隔；调整 WARN_HOURS 或通知渠道。
- 容器无法启动或端口不可达
  - 症状：Docker/Podman 报错或端口映射异常。
  - 处理：确认 bind 模式与端口映射；若使用桥接网络，注意容器回环绑定导致宿主访问受限。
- 沙箱参数被拒绝
  - 症状：host 网络、禁用 seccomp/AppArmor、加入其他容器网络命名空间。
  - 处理：改为 bridge/none 网络；提供自定义安全配置；移除危险参数。

**章节来源**
- [src/daemon/systemd.ts](file://src/daemon/systemd.ts#L433-L449)
- [scripts/auth-monitor.sh](file://scripts/auth-monitor.sh#L24-L66)
- [Dockerfile](file://Dockerfile#L216-L229)
- [src/agents/sandbox/validate-sandbox-security.ts](file://src/agents/sandbox/validate-sandbox-security.ts#L283-L306)

## 结论
Linux 平台为 OpenClaw 提供了从本地 Node 到 systemd 用户服务、再到 Docker/Podman 容器化的完整部署路径。通过严格的沙箱安全策略、健康检查与资源限制，以及认证监控与 Lingering 支持，OpenClaw 在 Linux 上实现了安全、稳定与可维护的运行体验。建议根据实际场景选择合适的部署方式，并结合本文提供的优化与排障建议进行落地。

## 附录
- 快速开始（VPS）
  - 安装 Node 22+，全局安装 openclaw，执行 onboard 安装守护进程并通过 SSH 端口转发访问 Web 控制台。
- systemd 用户服务示例
  - 在用户目录创建服务单元文件，设置 ExecStart、重启策略与默认目标。
- Docker/Podman 选项
  - Dockerfile 支持 slim 变体、扩展依赖与浏览器预装；Compose 提供网关与 CLI 编排；Podman 一键安装脚本简化 rootless 部署。

**章节来源**
- [docs/platforms/linux.md](file://docs/platforms/linux.md#L16-L95)
- [Dockerfile](file://Dockerfile#L1-L231)
- [docker-compose.yml](file://docker-compose.yml#L1-L77)
- [setup-podman.sh](file://setup-podman.sh#L1-L313)