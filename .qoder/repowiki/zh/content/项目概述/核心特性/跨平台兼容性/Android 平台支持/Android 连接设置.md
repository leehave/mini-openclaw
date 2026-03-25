# Android 连接设置

<cite>
**本文引用的文件**
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewayDiscovery.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewayDiscovery.kt)
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt)
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewayEndpoint.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewayEndpoint.kt)
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewayTls.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewayTls.kt)
- [apps/android/app/src/main/java/ai/openclaw/app/node/ConnectionManager.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/ConnectionManager.kt)
- [apps/android/app/src/main/java/ai/openclaw/app/ui/OnboardingFlow.kt](file://apps/android/app/src/main/java/ai/openclaw/app/ui/OnboardingFlow.kt)
- [apps/android/app/src/main/java/ai/openclaw/app/node/DebugHandler.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/DebugHandler.kt)
- [docs/platforms/android.md](file://docs/platforms/android.md)
- [docs/gateway/discovery.md](file://docs/gateway/discovery.md)
- [src/gateway/server-discovery-runtime.ts](file://src/gateway/server-discovery-runtime.ts)
- [src/infra/bonjour-discovery.ts](file://src/infra/bonjour-discovery.ts)
- [src/gateway/server-tailscale.ts](file://src/gateway/server-tailscale.ts)
- [src/infra/tailscale.ts](file://src/infra/tailscale.ts)
- [src/infra/tailnet.ts](file://src/infra/tailnet.ts)
- [src/gateway/net.ts](file://src/gateway/net.ts)
- [extensions/device-pair/index.ts](file://extensions/device-pair/index.ts)
- [src/cli/qr-cli.ts](file://src/cli/qr-cli.ts)
- [src/pairing/pairing-store.ts](file://src/pairing/pairing-store.ts)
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
本文件面向 Android 节点（客户端）与网关（服务端）的连接设置，系统性阐述从前置条件、网关启动配置、mDNS/NSD 发现、WebSocket 建连到设备配对与认证的完整流程；并覆盖不同网络环境（同一局域网、Tailscale 尾网、手动主机端口）下的连接策略，以及连接验证与故障排除方法。

## 项目结构
Android 客户端通过本地发现与 WebSocket 连接实现与网关的通信；网关侧负责发布 Bonjour 服务、支持 Tailscale 暴露与 CLI 配置。文档与运行时脚本共同定义了跨平台的发现与传输策略。

```mermaid
graph TB
subgraph "Android 客户端"
A1["GatewayDiscovery<br/>NSD + DNS-SD 解析"]
A2["GatewaySession<br/>WebSocket 连接"]
A3["ConnectionManager<br/>TLS 参数解析"]
A4["OnboardingFlow<br/>配对/手动输入"]
end
subgraph "网关服务端"
G1["Bonjour 广告<br/>TXT/服务记录"]
G2["Tailscale 暴露<br/>serve/funnel"]
G3["CLI 配置<br/>resolveGatewayUrl/QR"]
end
A1 --> |"发现 _openclaw-gw._tcp"| G1
A2 --> |"ws/wss"| G1
A3 --> |"校验/存储指纹"| A2
A4 --> |"Setup Code/Manual"| A1
A4 --> |"Setup Code/Manual"| A2
G3 --> |"生成/解析 Setup Code"| A4
G2 --> |"MagicDNS/尾网 IP"| A1
```

**图表来源**
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewayDiscovery.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewayDiscovery.kt#L46-L173)
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt#L219-L303)
- [apps/android/app/src/main/java/ai/openclaw/app/node/ConnectionManager.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/ConnectionManager.kt#L25-L75)
- [src/gateway/server-discovery-runtime.ts](file://src/gateway/server-discovery-runtime.ts#L41-L58)
- [src/gateway/server-tailscale.ts](file://src/gateway/server-tailscale.ts#L9-L58)
- [src/cli/qr-cli.ts](file://src/cli/qr-cli.ts#L198-L247)

**章节来源**
- [docs/platforms/android.md](file://docs/platforms/android.md#L24-L106)
- [docs/gateway/discovery.md](file://docs/gateway/discovery.md#L10-L124)

## 核心组件
- 发现与解析：GatewayDiscovery 使用 NSD 与 DNS-SD 解析本地与广域（Tailscale Split-DNS）的网关服务，提取 SRV/A/AAAA 与 TXT 字段，构建 GatewayEndpoint。
- 会话与建连：GatewaySession 基于 OkHttp WebSocket 建立 ws/wss 连接，处理“connect”挑战、鉴权与事件分发。
- TLS 参数：ConnectionManager 根据存储指纹、手动 TLS 开关与发现提示决定是否启用严格校验或 TOFU 收集。
- 配对与 Setup Code：OnboardingFlow 支持扫描二维码（Setup Code）或手动输入主机/端口；CLI 侧生成/解析 Setup Code 供分享。
- 网关侧广告与暴露：服务端通过 Bonjour 广告 TXT 键（如 gatewayPort、gatewayTls、tailnetDns），在 Tailscale 下可启用 serve/funnel。

**章节来源**
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewayDiscovery.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewayDiscovery.kt#L129-L167)
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt#L219-L303)
- [apps/android/app/src/main/java/ai/openclaw/app/node/ConnectionManager.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/ConnectionManager.kt#L25-L75)
- [apps/android/app/src/main/java/ai/openclaw/app/ui/OnboardingFlow.kt](file://apps/android/app/src/main/java/ai/openclaw/app/ui/OnboardingFlow.kt#L454-L959)
- [src/gateway/server-discovery-runtime.ts](file://src/gateway/server-discovery-runtime.ts#L41-L58)
- [src/gateway/server-tailscale.ts](file://src/gateway/server-tailscale.ts#L9-L58)

## 架构总览
Android 与网关之间的连接链路由“发现—路由—TLS—WebSocket”四步构成，并在不同网络环境下采用差异化策略。

```mermaid
sequenceDiagram
participant UI as "Android OnboardingFlow"
participant Disc as "GatewayDiscovery"
participant Sess as "GatewaySession"
participant Gate as "Gateway(服务端)"
UI->>Disc : 启动本地/广域发现
Disc-->>UI : 返回候选 GatewayEndpoint 列表
UI->>Sess : 选择 Endpoint + 配对参数(token/password)
Sess->>Gate : 建立 ws/wss 连接
Gate-->>Sess : "connect.challenge"(nonce)
Sess->>Gate : "connect"(签名/设备信息/权限)
Gate-->>Sess : 认证结果/会话快照
Sess-->>UI : 连接成功(保存主会话键/画布URL)
```

**图表来源**
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewayDiscovery.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewayDiscovery.kt#L92-L127)
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt#L305-L360)
- [src/gateway/server-discovery-runtime.ts](file://src/gateway/server-discovery-runtime.ts#L41-L58)

## 详细组件分析

### 组件一：GatewayDiscovery（mDNS/NSD 与 DNS-SD 发现）
- 本地发现：通过 NsdManager 对 _openclaw-gw._tcp 服务类型进行浏览，解析 NSEC 服务得到 host/port，并从 TXT 中提取显示名、端口、TLS 与尾网 DNS 提示。
- 广域发现：当存在 OPENCLAW_WIDE_AREA_DOMAIN 时，周期性执行 PTR/SRV/A/AAAA 查询，合并结果形成“远端网关”列表。
- 路由优先级：服务端 SRV/A/AAAA 解析结果优先于 TXT 字段（如 lanHost、gatewayPort）用于实际路由。
- 状态文本：聚合本地与广域查询状态，便于用户感知发现进度。

```mermaid
flowchart TD
Start(["开始"]) --> Local["启动本地 NSD 浏览"]
Local --> Found{"发现服务?"}
Found --> |是| Resolve["Nsd 解析 SRV/A/AAAA + TXT"]
Found --> |否| WideCheck["检查广域域名"]
Resolve --> BuildEP["构建 GatewayEndpoint"]
WideCheck --> |有| Unicast["PTR/SRV/A/AAAA 查询"]
WideCheck --> |无| Done["发布空列表"]
Unicast --> Merge["合并本地/广域结果"]
BuildEP --> Publish["更新状态流"]
Merge --> Publish
Publish --> Done
```

**图表来源**
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewayDiscovery.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewayDiscovery.kt#L92-L173)
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewayEndpoint.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewayEndpoint.kt#L3-L14)

**章节来源**
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewayDiscovery.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewayDiscovery.kt#L92-L173)
- [docs/gateway/discovery.md](file://docs/gateway/discovery.md#L45-L98)

### 组件二：GatewaySession（WebSocket 连接与认证）
- 连接建立：根据 TLS 参数选择 ws 或 wss，OkHttp 新建 WebSocket 并等待 onOpen。
- 挑战与握手：收到服务端“connect.challenge”后提取 nonce，构造 connect 请求（包含设备签名、角色/权限、可选 token/password）。
- 成功回调：解析返回的 server/host、canvasHostUrl、会话快照与主会话键，触发 UI 回调。
- 错误处理：连接失败或被关闭时清理挂起请求并回退重连。

```mermaid
sequenceDiagram
participant S as "GatewaySession.Connection"
participant WS as "OkHttp WebSocket"
participant GW as "Gateway"
S->>WS : 建立连接(ws/wss)
WS-->>S : onOpen
S->>GW : "connect.challenge"(等待 nonce)
GW-->>S : "connect.challenge"(nonce)
S->>GW : "connect"(签名/权限/token)
GW-->>S : 认证结果/会话快照
S-->>S : 保存 canvasHostUrl/mainSessionKey
```

**图表来源**
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt#L219-L303)
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt#L345-L378)

**章节来源**
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt#L219-L378)

### 组件三：TLS 参数与信任策略（ConnectionManager + GatewayTls）
- 存储优先：若已有存储指纹，强制要求匹配，不接受发现 TXT 的非权威提示。
- 手动模式：当用户勾选“手动 TLS”，即使未存储指纹也强制 TLS；若允许 TOFU，则首次连接后可收集并存储指纹。
- 默认行为：若发现提示 TLS 可信但无存储指纹，不立即信任 TXT，避免被伪造。

```mermaid
flowchart TD
Start(["解析 TLS 参数"]) --> IsManual{"是否手动模式?"}
IsManual --> |是| ManualTLS{"手动 TLS 已开启?"}
ManualTLS --> |否| None["不启用 TLS 参数"]
ManualTLS --> |是| AllowTOFU{"允许 TOFU?"}
AllowTOFU --> |是| Store["收集并存储指纹"]
AllowTOFU --> |否| ForceTLS["强制 TLS(无指纹)"]
IsManual --> |否| Stored{"是否有存储指纹?"}
Stored --> |是| Pin["严格校验存储指纹"]
Stored --> |否| Hint{"发现提示 TLS?"}
Hint --> |是| Warn["不信任 TXT，仅提示 TLS 可用"]
Hint --> |否| None
```

**图表来源**
- [apps/android/app/src/main/java/ai/openclaw/app/node/ConnectionManager.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/ConnectionManager.kt#L25-L75)
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewayTls.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewayTls.kt#L35-L82)

**章节来源**
- [apps/android/app/src/main/java/ai/openclaw/app/node/ConnectionManager.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/ConnectionManager.kt#L25-L75)
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewayTls.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewayTls.kt#L35-L82)

### 组件四：配对与 Setup Code（OnboardingFlow + CLI）
- 扫描二维码：OnboardingFlow 识别 Setup Code 并切换到“Setup Code”模式，自动填充目标网关地址。
- 手动模式：支持手动输入主机、端口、TLS 与认证（token/password）。
- CLI 生成：CLI 侧解析当前网关 URL 与认证配置，生成 Setup Code（含 URL、token/password），可输出 ASCII QR 或 JSON。

```mermaid
sequenceDiagram
participant User as "用户"
participant UI as "OnboardingFlow"
participant CLI as "CLI/扩展"
participant Pair as "配对存储"
User->>CLI : 生成 Setup Code
CLI-->>User : 输出 Setup Code(JSON/ASCII QR)
User->>UI : 扫描二维码/手动输入
UI->>Pair : 写入配对请求(待批准)
User->>CLI : 在网关侧批准/拒绝
CLI-->>UI : 更新配对状态
```

**图表来源**
- [apps/android/app/src/main/java/ai/openclaw/app/ui/OnboardingFlow.kt](file://apps/android/app/src/main/java/ai/openclaw/app/ui/OnboardingFlow.kt#L454-L959)
- [src/cli/qr-cli.ts](file://src/cli/qr-cli.ts#L198-L247)
- [extensions/device-pair/index.ts](file://extensions/device-pair/index.ts#L396-L431)
- [src/pairing/pairing-store.ts](file://src/pairing/pairing-store.ts#L192-L237)

**章节来源**
- [apps/android/app/src/main/java/ai/openclaw/app/ui/OnboardingFlow.kt](file://apps/android/app/src/main/java/ai/openclaw/app/ui/OnboardingFlow.kt#L454-L959)
- [src/cli/qr-cli.ts](file://src/cli/qr-cli.ts#L198-L247)
- [extensions/device-pair/index.ts](file://extensions/device-pair/index.ts#L396-L431)
- [src/pairing/pairing-store.ts](file://src/pairing/pairing-store.ts#L192-L237)

### 组件五：不同网络环境下的连接策略
- 同一局域网（Bonjour）：本地 NSD 浏览 _openclaw-gw._tcp，使用 SRV/A/AAAA 解析出的主机与端口直连。
- Tailscale 尾网：通过 Split-DNS 将域名解析到网关尾网 IP/MagicDNS，结合 Bonjour 广告中的 tailnetDns 提示，实现跨网络直连。
- 手动主机端口：当发现不可用时，使用手动输入的主机与端口（建议 TLS），必要时携带 token/password。

```mermaid
graph LR
A["同一局域网(LAN)"] --> B["Bonjour(NSD) + 本地直连"]
C["Tailscale 尾网"] --> D["Split-DNS + Bonjour 广告"]
E["手动主机端口"] --> F["TLS 强制(建议)"]
```

**图表来源**
- [docs/gateway/discovery.md](file://docs/gateway/discovery.md#L45-L98)
- [src/gateway/server-tailscale.ts](file://src/gateway/server-tailscale.ts#L9-L58)
- [src/infra/tailscale.ts](file://src/infra/tailscale.ts#L392-L430)
- [src/infra/tailnet.ts](file://src/infra/tailnet.ts#L1-L59)
- [src/gateway/net.ts](file://src/gateway/net.ts#L12-L37)

**章节来源**
- [docs/gateway/discovery.md](file://docs/gateway/discovery.md#L86-L108)
- [src/gateway/server-tailscale.ts](file://src/gateway/server-tailscale.ts#L9-L58)
- [src/infra/tailscale.ts](file://src/infra/tailscale.ts#L392-L430)
- [src/infra/tailnet.ts](file://src/infra/tailnet.ts#L1-L59)
- [src/gateway/net.ts](file://src/gateway/net.ts#L12-L37)

## 依赖关系分析
- Android 发现层依赖系统 NSD/DNS-SD 与 DNS 解析器；路由以 SRV/A/AAAA 为准，TXT 仅作提示。
- 会话层依赖 OkHttp WebSocket 与 TLS 配置；connect 握手依赖设备签名与角色/权限声明。
- 网关侧依赖 Bonjour 广告与 Tailscale 暴露；CLI 与扩展负责生成/解析 Setup Code 并与配对存储交互。

```mermaid
graph TB
D["GatewayDiscovery"] --> EP["GatewayEndpoint"]
EP --> CM["ConnectionManager"]
CM --> TLS["GatewayTls"]
TLS --> WS["GatewaySession"]
WS --> GW["Gateway(服务端)"]
CLI["CLI/扩展"] --> EP
CLI --> Pair["配对存储"]
Pair --> WS
```

**图表来源**
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewayDiscovery.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewayDiscovery.kt#L129-L167)
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewayEndpoint.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewayEndpoint.kt#L3-L14)
- [apps/android/app/src/main/java/ai/openclaw/app/node/ConnectionManager.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/ConnectionManager.kt#L25-L75)
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewayTls.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewayTls.kt#L35-L82)
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt#L219-L303)
- [src/cli/qr-cli.ts](file://src/cli/qr-cli.ts#L198-L247)
- [extensions/device-pair/index.ts](file://extensions/device-pair/index.ts#L396-L431)
- [src/pairing/pairing-store.ts](file://src/pairing/pairing-store.ts#L192-L237)

**章节来源**
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewayDiscovery.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewayDiscovery.kt#L129-L167)
- [apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt](file://apps/android/app/src/main/java/ai/openclaw/app/gateway/GatewaySession.kt#L219-L303)
- [src/cli/qr-cli.ts](file://src/cli/qr-cli.ts#L198-L247)
- [extensions/device-pair/index.ts](file://extensions/device-pair/index.ts#L396-L431)
- [src/pairing/pairing-store.ts](file://src/pairing/pairing-store.ts#L192-L237)

## 性能考虑
- 发现轮询：广域 DNS-SD 查询按固定间隔执行，避免频繁阻塞 UI；本地 NSD 浏览为系统事件驱动，响应迅速。
- 连接退避：断线重连采用指数退避上限控制，降低风暴式重试。
- TLS 探针：指纹探测在短超时内完成，避免阻塞主流程。
- 日志裁剪：调试日志按行过滤噪声，限制输出大小，兼顾可观测性与性能。

[本节为通用指导，无需特定文件引用]

## 故障排除指南
- 日志检查
  - Android：通过 DebugHandler 收集 logcat 与相机调试日志，辅助定位网络与媒体问题。
  - 网关：确认 Bonjour 广告已启用，查看监听地址与端口；Tailnet 模式下检查 MagicDNS 与 serve/funnel 状态。
- DNS-SD 查询
  - 在网关主机执行 dns-sd -B/_openclaw-gw._tcp local. 验证服务是否被正确发布。
  - 若跨网络，确认 Tailscale Split-DNS 已将域名指向网关 DNS；客户端应能解析 PTR/SRV/A/AAAA。
- 连接状态确认
  - Android：OnboardingFlow 显示“连接中/重连中/离线”状态；若长时间停留在“离线”，检查 TLS 参数与证书指纹。
  - 网关：使用 openclaw nodes status 或 gateway call node.list 验证节点在线与会话状态。
- 配对与认证
  - 若使用 Setup Code，确保 CLI 生成的 URL、token/password 与 OnboardingFlow 输入一致。
  - 若使用手动模式，确认主机/端口可达且 TLS 正确；必要时开启 TOFU 并保存指纹。

**章节来源**
- [apps/android/app/src/main/java/ai/openclaw/app/node/DebugHandler.kt](file://apps/android/app/src/main/java/ai/openclaw/app/node/DebugHandler.kt#L93-L118)
- [docs/platforms/android.md](file://docs/platforms/android.md#L54-L112)
- [docs/gateway/discovery.md](file://docs/gateway/discovery.md#L45-L98)
- [src/gateway/server-tailscale.ts](file://src/gateway/server-tailscale.ts#L9-L58)
- [src/infra/tailscale.ts](file://src/infra/tailscale.ts#L392-L430)

## 结论
Android 节点通过本地与广域 DNS-SD 发现网关，结合严格的 TLS 参数策略与 WebSocket 握手完成安全连接；在不同网络环境下（LAN、Tailscale、手动）提供一致的用户体验。配合 CLI 生成的 Setup Code 与网关侧配对管理，可快速完成设备配对与长期稳定连接。

[本节为总结，无需特定文件引用]

## 附录
- 快速检查清单
  - 网关已启动并监听 ws/wss 端口
  - Bonjour 广告正常，dns-sd 可见服务
  - Android 可解析并连接到网关（LAN/Tailscale）
  - TLS 参数符合预期（存储指纹/TOFU/强制 TLS）
  - 配对请求已在网关侧批准
  - 使用 openclaw nodes status 验证节点在线

[本节为补充信息，无需特定文件引用]