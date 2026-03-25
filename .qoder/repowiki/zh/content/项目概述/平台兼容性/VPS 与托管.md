# VPS 与托管

<cite>
**本文引用的文件**
- [vps.md](file://docs/vps.md)
- [index.md](file://docs/install/index.md)
- [fly.md](file://docs/install/fly.md)
- [gcp.md](file://docs/install/gcp.md)
- [hetzner.md](file://docs/install/hetzner.md)
- [exe-dev.md](file://docs/install/exe-dev.md)
- [railway.mdx](file://docs/install/railway.mdx)
- [northflank.mdx](file://docs/install/northflank.mdx)
- [oracle.md](file://docs/platforms/oracle.md)
- [docker.md](file://docs/install/docker.md)
- [podman.md](file://docs/install/podman.md)
- [ansible.md](file://docs/install/ansible.md)
- [auth-monitoring.md](file://docs/automation/auth-monitoring.md)
- [cron-jobs.md](file://docs/automation/cron-jobs.md)
- [webhook.md](file://docs/automation/webhook.md)
- [hooks.md](file://docs/automation/hooks.md)
- [poll.md](file://docs/automation/poll.md)
- [troubleshooting.md](file://docs/automation/troubleshooting.md)
</cite>

## 目录
1. [简介](#简介)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖关系分析](#依赖关系分析)
7. [性能考量](#性能考量)
8. [故障排查指南](#故障排查指南)
9. [结论](#结论)
10. [附录](#附录)

## 简介
本文件面向在 VPS 与云托管平台上运行 OpenClaw Gateway 的用户，系统梳理了多类云服务提供商（Fly.io、Hetzner、Google Cloud Platform、exe.dev、Railway、Northflank、Oracle Cloud）的兼容性与部署要点，并给出网络配置、域名与 SSL、认证与访问控制、监控与自动化等关键主题的最佳实践。内容兼顾入门与进阶，既可作为快速上手指南，也可作为生产级部署参考。

## 项目结构
本仓库将“安装与托管”相关文档集中在 docs/install 与 docs/platforms 目录下，涵盖：
- 安装与更新：通用安装方法、Docker/Podman/Ansible 等容器化与自动化部署路径
- 平台指南：各云厂商与托管平台的专用部署说明
- 自动化：定时任务、钩子、Webhook、轮询等自动化能力

```mermaid
graph TB
A["安装与托管总览<br/>docs/install/index.md"] --> B["Fly.io 部署<br/>docs/install/fly.md"]
A --> C["GCP Compute Engine 部署<br/>docs/install/gcp.md"]
A --> D["Hetzner Docker 部署<br/>docs/install/hetzner.md"]
A --> E["exe.dev 托管<br/>docs/install/exe-dev.md"]
A --> F["Railway 一键部署<br/>docs/install/railway.mdx"]
A --> G["Northflank 一键部署<br/>docs/install/northflank.mdx"]
A --> H["Oracle Cloud ARM 免费层<br/>docs/platforms/oracle.md"]
A --> I["Docker 容器化部署<br/>docs/install/docker.md"]
A --> J["Podman 根容器部署<br/>docs/install/podman.md"]
A --> K["Ansible 自动化加固部署<br/>docs/install/ansible.md"]
L["自动化总览<br/>docs/automation/*"] --> M["认证监控<br/>docs/automation/auth-monitoring.md"]
L --> N["定时任务(Cron)<br/>docs/automation/cron-jobs.md"]
L --> O["Webhook 入口<br/>docs/automation/webhook.md"]
L --> P["事件钩子(Hooks)<br/>docs/automation/hooks.md"]
L --> Q["轮询消息<br/>docs/automation/poll.md"]
L --> R["自动化排障<br/>docs/automation/troubleshooting.md"]
```

图表来源
- [index.md](file://docs/install/index.md#L1-L219)
- [fly.md](file://docs/install/fly.md#L1-L491)
- [gcp.md](file://docs/install/gcp.md#L1-L525)
- [hetzner.md](file://docs/install/hetzner.md#L1-L357)
- [exe-dev.md](file://docs/install/exe-dev.md#L1-L127)
- [railway.mdx](file://docs/install/railway.mdx#L1-L100)
- [northflank.mdx](file://docs/install/northflank.mdx#L1-L54)
- [oracle.md](file://docs/platforms/oracle.md#L1-L304)
- [docker.md](file://docs/install/docker.md#L1-L844)
- [podman.md](file://docs/install/podman.md#L1-L123)
- [ansible.md](file://docs/install/ansible.md#L1-L209)
- [auth-monitoring.md](file://docs/automation/auth-monitoring.md#L1-L45)
- [cron-jobs.md](file://docs/automation/cron-jobs.md#L1-L685)
- [webhook.md](file://docs/automation/webhook.md#L1-L216)
- [hooks.md](file://docs/automation/hooks.md#L1-L1050)
- [poll.md](file://docs/automation/poll.md#L1-L87)
- [troubleshooting.md](file://docs/automation/troubleshooting.md#L1-L123)

章节来源
- [index.md](file://docs/install/index.md#L1-L219)

## 核心组件
- 网关与控制界面：Gateway 运行于 VPS/VM 上，作为状态与工作区的权威来源；通过 Control UI 或 Tailscale/SSH 访问。
- 持久化存储：通过挂载卷或主机目录持久化配置、会话与工作区数据。
- 认证与访问控制：默认建议绑定 loopback 并使用网关令牌或密码；公网暴露需配合安全策略与代理。
- 远程访问：支持 SSH 隧道、Tailscale Serve、反向代理与 HTTPS。
- 自动化与监控：内置 Cron 调度、Webhook 入口、事件钩子、认证过期监控与排障工具。

章节来源
- [vps.md](file://docs/vps.md#L9-L103)
- [docker.md](file://docs/install/docker.md#L35-L844)
- [auth-monitoring.md](file://docs/automation/auth-monitoring.md#L9-L45)

## 架构总览
下图展示了典型云端部署的组件交互：Gateway 在 VPS/VM 上运行，持久化到卷/主机目录；通过反向代理或平台提供的 HTTPS 提供 Control UI；自动化模块（Cron、Webhook、Hooks）与通道适配器协同工作。

```mermaid
graph TB
subgraph "客户端"
U["浏览器/设备"]
end
subgraph "云平台/托管"
LB["反向代理/负载均衡<br/>可选"]
GW["OpenClaw Gateway"]
VOL["持久化卷/主机目录"]
CH["通道适配器<br/>Discord/Telegram/..."]
MON["自动化组件<br/>Cron/Webhook/Hooks"]
end
U --> LB --> GW
GW --> VOL
GW --> CH
GW --> MON
```

图表来源
- [gcp.md](file://docs/install/gcp.md#L28-L525)
- [fly.md](file://docs/install/fly.md#L12-L491)
- [docker.md](file://docs/install/docker.md#L35-L844)
- [cron-jobs.md](file://docs/automation/cron-jobs.md#L10-L685)
- [webhook.md](file://docs/automation/webhook.md#L9-L216)
- [hooks.md](file://docs/automation/hooks.md#L9-L1050)

## 详细组件分析

### Fly.io 部署
- 适用场景：需要公网可访问且具备自动 HTTPS 的稳定 Gateway。
- 关键点：
  - 使用 flyctl 创建应用与持久卷，配置环境变量与进程命令。
  - 绑定到 LAN 并设置网关令牌以允许非 loopback 绑定。
  - 建议使用 2GB 内存起步，避免 OOM。
  - 支持私有部署（无公网 IP），通过本地代理、WireGuard 或 SSH 访问。
- 成本：约 $10-15/月（视用量与区域）。

```mermaid
sequenceDiagram
participant Dev as "开发者"
participant Fly as "Fly.io"
participant App as "OpenClaw 应用"
participant Vol as "持久卷"
Dev->>Fly : "创建应用与卷"
Dev->>Fly : "设置密钥与环境变量"
Dev->>Fly : "部署镜像"
Fly->>App : "启动 GatewayLAN 绑定 + 令牌"
App->>Vol : "读写配置与工作区"
Dev->>Fly : "访问 Control UI自动 HTTPS"
```

图表来源
- [fly.md](file://docs/install/fly.md#L21-L491)

章节来源
- [fly.md](file://docs/install/fly.md#L10-L491)

### GCP Compute Engine（Docker）
- 适用场景：追求完全自控、可复现构建与二进制持久化的生产环境。
- 关键点：
  - 在 Debian/Ubuntu VM 上安装 Docker，构建镜像并启动 Gateway。
  - 将 ~/.openclaw 与 ~/.openclaw/workspace 挂载到主机，确保重启/重建不丢失数据。
  - 推荐保持 Gateway loopback 绑定并通过 SSH 隧道访问 Control UI。
  - 可按需烘焙外部二进制到镜像，避免运行时安装导致丢失。
- 成本：e2-small 起步，约 $12/月；根据负载选择 e2-medium 或更高规格。

```mermaid
flowchart TD
Start(["开始"]) --> CreateVM["创建 GCE 实例"]
CreateVM --> InstallDocker["安装 Docker 与 Compose"]
InstallDocker --> BuildImage["构建镜像可烘焙二进制"]
BuildImage --> MountVolumes["挂载持久化卷"]
MountVolumes --> Launch["启动 Gatewayloopback + 令牌"]
Launch --> Access["通过 SSH 隧道访问 Control UI"]
Access --> End(["完成"])
```

图表来源
- [gcp.md](file://docs/install/gcp.md#L113-L525)

章节来源
- [gcp.md](file://docs/install/gcp.md#L10-L525)

### Hetzner（Docker）
- 适用场景：低成本、稳定的长期运行，适合个人或小团队。
- 关键点：
  - 在 Ubuntu/Debian VPS 上安装 Docker，准备持久化目录并设置权限。
  - 通过 Docker Compose 启动 Gateway，建议使用 loopback + 令牌。
  - 可选 Terraform 基础设施脚本实现可重复部署与安全加固。
- 成本：约 $4-5/月起（以 2026 年价格对比为准）。

章节来源
- [hetzner.md](file://docs/install/hetzner.md#L11-L357)

### exe.dev（VM + HTTPS 代理）
- 适用场景：无需自建 VPS，即可获得远程访问的 HTTPS 端点。
- 关键点：
  - 使用 exe.dev 的 Agent（Shelley）一键安装 OpenClaw，或手动安装后配置 nginx 反代。
  - 默认通过 exe.dev 的认证与 HTTPS 代理对外提供服务。
  - 更新流程简单，直接升级全局包并重启 Gateway。

章节来源
- [exe-dev.md](file://docs/install/exe-dev.md#L9-L127)

### Railway 与 Northflank（一键部署）
- 适用场景：零服务器运维经验，通过浏览器完成初始化与配置。
- 关键点：
  - 提供 Web 设置向导与持久卷，便于快速上线。
  - 需要设置必要的环境变量（如 SETUP_PASSWORD、端口映射等）。
  - 适合开发测试与轻量生产，迁移至自有 VPS 时可导出备份。

章节来源
- [railway.mdx](file://docs/install/railway.mdx#L1-L100)
- [northflank.mdx](file://docs/install/northflank.mdx#L1-L54)

### Oracle Cloud（免费 ARM）
- 适用场景：利用免费层资源运行 Gateway，适合低频或测试场景。
- 关键点：
  - 使用 Tailscale 与 VCN 安全加固，仅开放必要端口。
  - 建议绑定 loopback 并启用 Tailscale Serve，实现自动 HTTPS 与身份认证。
  - 若遇到 ARM 二进制兼容问题，优先使用系统包或寻找 aarch64 版本。

章节来源
- [oracle.md](file://docs/platforms/oracle.md#L10-L304)

### Docker 与 Podman 部署
- 适用场景：需要隔离的容器化运行环境，或在本地/CI 中验证部署流程。
- 关键点：
  - Docker：使用 docker-setup.sh 快速引导，支持沙箱、额外挂载与命名卷。
  - Podman：rootless 运行，支持 systemd Quadlet 服务化，便于生产部署。
  - 注意权限与端口映射，确保持久化卷归属正确用户。

章节来源
- [docker.md](file://docs/install/docker.md#L9-L844)
- [podman.md](file://docs/install/podman.md#L8-L123)

### Ansible 自动化加固部署
- 适用场景：需要防火墙隔离、VPN 访问与系统级安全加固的生产环境。
- 关键点：
  - 通过 openclaw-ansible 一键安装，包含 UFW、Docker、Tailscale、Systemd 等。
  - Gateway 绑定 loopback，仅通过 Tailscale 访问，降低攻击面。
  - 支持重新运行 Playbook 以调整配置。

章节来源
- [ansible.md](file://docs/install/ansible.md#L10-L209)

## 依赖关系分析
- 网络与访问控制
  - Gateway 默认 loopback 绑定，结合网关令牌或密码进行访问控制。
  - 公网暴露需配合反向代理、平台 HTTPS 与严格 CORS/Origin 白名单。
  - Tailscale Serve 提供自动 HTTPS 与基于 Tailnet 的访问。
- 存储与持久化
  - 容器化部署：通过卷挂载持久化 ~/.openclaw 与 workspace。
  - 云平台：使用平台卷或主机目录，确保重启/重建不丢失数据。
- 自动化与监控
  - Cron 调度：内置调度器，支持主会话与隔离会话两种执行模式。
  - Webhook：提供受令牌保护的 HTTP 入口，用于外部系统触发。
  - 事件钩子：对命令、消息、会话等事件进行扩展处理。
  - 认证监控：通过 CLI 检测模型提供商 OAuth 过期状态，支持告警脚本与 systemd 定时器。

```mermaid
graph LR
A["Gateway"] -- "Cron 调度" --> B["定时任务"]
A -- "Webhook 入口" --> C["外部系统"]
A -- "事件钩子" --> D["审计/扩展"]
A -- "认证监控" --> E["OAuth 状态检查"]
A -- "持久化" --> F["卷/主机目录"]
```

图表来源
- [cron-jobs.md](file://docs/automation/cron-jobs.md#L10-L685)
- [webhook.md](file://docs/automation/webhook.md#L9-L216)
- [hooks.md](file://docs/automation/hooks.md#L9-L1050)
- [auth-monitoring.md](file://docs/automation/auth-monitoring.md#L9-L45)
- [gcp.md](file://docs/install/gcp.md#L202-L525)
- [docker.md](file://docs/install/docker.md#L539-L844)

章节来源
- [cron-jobs.md](file://docs/automation/cron-jobs.md#L1-L685)
- [webhook.md](file://docs/automation/webhook.md#L1-L216)
- [hooks.md](file://docs/automation/hooks.md#L1-L1050)
- [auth-monitoring.md](file://docs/automation/auth-monitoring.md#L1-L45)

## 性能考量
- 虚拟机与 CPU/内存
  - 小型 VM（如 e2-micro）可能在构建阶段出现 OOM；建议至少 e2-small，或使用 SSD 磁盘减少冷启动随机 I/O。
  - ARM 架构下注意二进制兼容性，优先使用 aarch64 版本或系统包。
- 启动与缓存
  - 在低功耗 VM/ARM 主机上启用 Node 编译缓存与禁用自重启路径，可显著改善首次命令启动时间。
- 容器化部署
  - Docker/Podman 镜像分层顺序优化，避免频繁重装依赖。
  - 沙箱容器使用 tmpfs 减少磁盘写入，但注意会话与日志的持久化策略。

章节来源
- [gcp.md](file://docs/install/gcp.md#L115-L525)
- [vps.md](file://docs/vps.md#L55-L103)
- [docker.md](file://docs/install/docker.md#L405-L844)

## 故障排查指南
- 常见问题定位
  - 使用 status、gateway status、logs --follow、doctor、channels status --probe 等命令快速诊断。
  - Cron 不触发：检查 cron.enabled、计划表达式与时区、最近运行记录。
  - 交付失败：确认 delivery.mode/target 是否正确，通道凭据是否有效。
  - Heartbeat 被抑制：检查 activeHours、quiet-hours、请求排队状态。
- 平台特定问题
  - Fly.io：健康检查失败、内存不足、锁文件冲突、配置未读取、状态未持久化。
  - GCP：SSH 连接被拒、OS Login 权限、OOM、机器类型不足。
  - Hetzner：Docker 安装、权限与挂载、二进制烘焙、SSH 隧道。
  - exe.dev：Agent 安装、nginx 反代、HTTPS 与认证。
  - Railway/Northflank：环境变量缺失、端口映射错误、Volume 未挂载。

章节来源
- [troubleshooting.md](file://docs/automation/troubleshooting.md#L9-L123)
- [fly.md](file://docs/install/fly.md#L245-L491)
- [gcp.md](file://docs/install/gcp.md#L458-L525)
- [hetzner.md](file://docs/install/hetzner.md#L293-L357)
- [exe-dev.md](file://docs/install/exe-dev.md#L104-L127)
- [railway.mdx](file://docs/install/railway.mdx#L42-L100)
- [northflank.mdx](file://docs/install/northflank.mdx#L9-L54)

## 结论
- 对于入门与快速验证：Railway/Northflank 一键部署最省事；Fly.io 适合需要公网 HTTPS 的场景。
- 对于生产与自控：GCP/Hetzner 提供最佳性价比与可控性；Docker/Podman/Ansible 可满足隔离与自动化需求。
- 对于低成本与免费层：Oracle Cloud ARM 可作为长期测试与低频运行的选择。
- 无论何种方案，均应坚持“Loopback + 令牌/密码”的访问策略，结合反向代理或平台 HTTPS，配合 Cron/Webhook/Hooks 与认证监控，形成完整的可观测与可维护体系。

## 附录

### 不同规模与用途的托管推荐
- 开发测试
  - 快速上线：Railway/Northflank 一键模板，设置 SETUP_PASSWORD 即可。
  - 本地验证：Docker/Podman 快速引导，便于调试与 CI。
- 生产环境
  - 自建 VPS：GCP/Hetzner，绑定 loopback + 令牌，通过 SSH 隧道或 Tailscale 访问。
  - 云托管：Fly.io（公网 HTTPS）、exe.dev（免运维代理）。
- 高可用部署
  - 多实例 + 负载均衡（需自建或平台支持），结合持久卷与健康检查。
  - 使用 Cron 的重试策略与 Webhook 的幂等设计，提升稳定性。

章节来源
- [railway.mdx](file://docs/install/railway.mdx#L9-L100)
- [northflank.mdx](file://docs/install/northflank.mdx#L9-L54)
- [gcp.md](file://docs/install/gcp.md#L10-L525)
- [hetzner.md](file://docs/install/hetzner.md#L11-L357)
- [fly.md](file://docs/install/fly.md#L10-L491)
- [exe-dev.md](file://docs/install/exe-dev.md#L9-L127)

### 网络配置、域名与 SSL
- 网络绑定
  - 默认 loopback + 令牌/密码；公网暴露需显式绑定 LAN 并配置可信 Origin。
  - Tailscale Serve 提供自动 HTTPS 与基于 Tailnet 的访问。
- 域名与 SSL
  - Fly.io：自动 HTTPS；Railway/Northflank：平台域名或自定义域名；exe.dev：由平台代理与认证。
  - 自建 VPS：通过 nginx/平台反代配置 HTTPS 与 WebSocket 支持。

章节来源
- [vps.md](file://docs/vps.md#L26-L103)
- [fly.md](file://docs/install/fly.md#L66-L120)
- [gcp.md](file://docs/install/gcp.md#L266-L422)
- [oracle.md](file://docs/platforms/oracle.md#L159-L213)
- [exe-dev.md](file://docs/install/exe-dev.md#L70-L127)

### 监控、备份与自动化最佳实践
- 监控
  - 认证过期：使用 openclaw models status --check 或脚本化定时检查。
  - Cron 与心跳：通过 cron status/list、system heartbeat last、channels status --probe 定位问题。
- 备份
  - 导出备份：Railway 提供 /setup/export；GCP/Hetzner 通过挂载卷定期打包。
  - 工作区与配置：定期归档 ~/.openclaw 与 workspace 目录。
- 自动化
  - Cron：区分主会话与隔离会话，合理设置 stagger 与 delivery。
  - Webhook：启用令牌鉴权，限制允许的 agentId 与 sessionKey 前缀。
  - Hooks：事件驱动扩展，注意异步与错误处理，避免阻塞命令处理。

章节来源
- [auth-monitoring.md](file://docs/automation/auth-monitoring.md#L9-L45)
- [cron-jobs.md](file://docs/automation/cron-jobs.md#L1-L685)
- [webhook.md](file://docs/automation/webhook.md#L9-L216)
- [hooks.md](file://docs/automation/hooks.md#L1-L1050)
- [troubleshooting.md](file://docs/automation/troubleshooting.md#L9-L123)
- [railway.mdx](file://docs/install/railway.mdx#L93-L100)
- [gcp.md](file://docs/install/gcp.md#L425-L442)