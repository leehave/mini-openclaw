# Nostr 集成

<cite>
**本文档引用的文件**
- [README.md](file://extensions/nostr/README.md)
- [index.ts](file://extensions/nostr/index.ts)
- [channel.ts](file://extensions/nostr/src/channel.ts)
- [config-schema.ts](file://extensions/nostr/src/config-schema.ts)
- [types.ts](file://extensions/nostr/src/types.ts)
- [nostr-bus.ts](file://extensions/nostr/src/nostr-bus.ts)
- [nostr-profile.ts](file://extensions/nostr/src/nostr-profile.ts)
- [metrics.ts](file://extensions/nostr/src/metrics.ts)
- [runtime.ts](file://extensions/nostr/src/runtime.ts)
- [nostr-state-store.ts](file://extensions/nostr/src/nostr-state-store.ts)
- [seen-tracker.ts](file://extensions/nostr/src/seen-tracker.ts)
- [nostr-profile-http.ts](file://extensions/nostr/src/nostr-profile-http.ts)
- [nostr.md](file://docs/zh-CN/channels/nostr.md)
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
本文件系统性阐述 OpenClaw 中 Nostr 渠道集成的实现与使用方法，覆盖以下关键主题：
- Nostr 协议实现：公私钥管理、事件签名与验证、消息加解密与广播机制
- 去中心化架构：中继服务器选择、连接健康度评估与电路断路器
- 事件过滤与安全：基于标签的快速过滤、重复事件去重、自消息环路防护
- NIP 标准应用：NIP-01（个人资料）、NIP-04（加密私信）、计划中的 NIP-17（礼物包裹私信）
- 扩展能力：HTTP 控制面（个人资料发布与导入）、状态持久化与指标监控
- 安全与隐私：密钥存储最佳实践、SSRF 防护、速率限制与反滥用

## 项目结构
Nostr 扩展位于 extensions/nostr，核心代码集中在 src 目录，主要模块职责如下：
- index.ts：插件入口，注册通道与 HTTP 路由
- channel.ts：Nostr 渠道插件实现，对接 OpenClaw 的通道框架
- config-schema.ts：配置与个人资料的 Zod 模式定义
- types.ts：账户解析与规范化逻辑
- nostr-bus.ts：Nostr 事件总线，负责订阅、解密、发送、健康与断路器
- nostr-profile.ts：个人资料事件（kind:0）的创建、发布与校验
- metrics.ts：全面的可观测性指标收集与快照
- runtime.ts：运行时存储与获取
- nostr-state-store.ts：事件处理进度与个人资料发布状态的持久化
- seen-tracker.ts：LRU + TTL 的已见事件追踪器
- nostr-profile-http.ts：个人资料的 HTTP 控制面（发布、导入、查询）

```mermaid
graph TB
subgraph "Nostr 扩展"
IDX["index.ts<br/>插件入口"]
CH["channel.ts<br/>通道插件"]
CFG["config-schema.ts<br/>配置与个人资料模式"]
TYP["types.ts<br/>账户解析"]
BUS["nostr-bus.ts<br/>事件总线"]
PROF["nostr-profile.ts<br/>个人资料事件"]
MET["metrics.ts<br/>指标系统"]
RUN["runtime.ts<br/>运行时"]
ST["nostr-state-store.ts<br/>状态持久化"]
SEEN["seen-tracker.ts<br/>去重追踪器"]
HTTP["nostr-profile-http.ts<br/>HTTP 控制面"]
end
IDX --> CH
CH --> BUS
CH --> TYP
CH --> CFG
CH --> RUN
BUS --> MET
BUS --> ST
BUS --> SEEN
BUS --> PROF
HTTP --> CH
HTTP --> PROF
```

图表来源
- [index.ts](file://extensions/nostr/index.ts#L1-L74)
- [channel.ts](file://extensions/nostr/src/channel.ts#L1-L345)
- [config-schema.ts](file://extensions/nostr/src/config-schema.ts#L1-L94)
- [types.ts](file://extensions/nostr/src/types.ts#L1-L117)
- [nostr-bus.ts](file://extensions/nostr/src/nostr-bus.ts#L1-L720)
- [nostr-profile.ts](file://extensions/nostr/src/nostr-profile.ts#L1-L278)
- [metrics.ts](file://extensions/nostr/src/metrics.ts#L1-L459)
- [runtime.ts](file://extensions/nostr/src/runtime.ts#L1-L7)
- [nostr-state-store.ts](file://extensions/nostr/src/nostr-state-store.ts#L1-L227)
- [seen-tracker.ts](file://extensions/nostr/src/seen-tracker.ts#L1-L290)
- [nostr-profile-http.ts](file://extensions/nostr/src/nostr-profile-http.ts#L1-L580)

章节来源
- [README.md](file://extensions/nostr/README.md#L1-L137)
- [index.ts](file://extensions/nostr/index.ts#L1-L74)

## 核心组件
- 插件注册与通道暴露
  - 在 index.ts 中通过 setNostrRuntime 注入运行时，注册 Nostr 渠道与 HTTP 路由
  - 提供 /api/channels/nostr 前缀路由，用于个人资料的查询、更新与导入
- 渠道插件实现
  - channel.ts 定义了 Nostr 渠道的元信息、能力、配置适配、配对与安全策略、出站发送等
  - 支持直聊（DM），MVP 不支持群组与媒体
- 事件总线与安全
  - nostr-bus.ts 实现订阅、解密、发送、健康评分、断路器与指标上报
  - 采用 p-tag 快速过滤、签名验证、自消息环路防护、时间戳过滤与去重
- 个人资料管理
  - nostr-profile.ts 将内部配置转换为 NIP-01 kind:0 内容，发布到多个中继
  - nostr-profile-http.ts 提供 HTTP 接口进行发布、导入与状态查询
- 配置与类型
  - config-schema.ts 定义 channels.nostr.* 配置与个人资料字段的校验
  - types.ts 负责账户 ID 规范化、默认账户解析与公私钥提取
- 运行时与状态
  - runtime.ts 提供全局运行时存取
  - nostr-state-store.ts 持久化事件处理进度与个人资料发布结果
  - seen-tracker.ts 提供 LRU + TTL 的去重追踪，防止内存膨胀

章节来源
- [index.ts](file://extensions/nostr/index.ts#L9-L71)
- [channel.ts](file://extensions/nostr/src/channel.ts#L29-L287)
- [nostr-bus.ts](file://extensions/nostr/src/nostr-bus.ts#L321-L589)
- [nostr-profile.ts](file://extensions/nostr/src/nostr-profile.ts#L127-L224)
- [nostr-profile-http.ts](file://extensions/nostr/src/nostr-profile-http.ts#L322-L368)
- [config-schema.ts](file://extensions/nostr/src/config-schema.ts#L59-L94)
- [types.ts](file://extensions/nostr/src/types.ts#L75-L117)
- [runtime.ts](file://extensions/nostr/src/runtime.ts#L4-L7)
- [nostr-state-store.ts](file://extensions/nostr/src/nostr-state-store.ts#L95-L158)
- [seen-tracker.ts](file://extensions/nostr/src/seen-tracker.ts#L44-L290)

## 架构总览
下图展示 Nostr 渠道在 OpenClaw 中的端到端工作流：从配置加载、账户解析、事件总线启动，到消息接收与回复、个人资料发布与导入。

```mermaid
sequenceDiagram
participant Cfg as "配置"
participant Types as "账户解析(types.ts)"
participant Ch as "通道(channel.ts)"
participant Bus as "事件总线(nostr-bus.ts)"
participant Pool as "SimplePool"
participant Relay as "中继"
participant HTTP as "HTTP 控制面(nostr-profile-http.ts)"
Cfg->>Types : 解析账户配置
Types-->>Ch : 返回 ResolvedNostrAccount
Ch->>Bus : startNostrBus(私钥, 中继, 回调)
Bus->>Pool : subscribeMany(kinds=[4], since)
Pool-->>Bus : onEvent(加密 DM)
Bus->>Bus : 验签/去重/过滤
Bus-->>Ch : onMessage(sender, text, reply)
Ch->>Ch : 转发至消息管道
Ch->>Bus : reply(response)
Bus->>Pool : publish(relay, 加密回复)
Pool->>Relay : 发送事件
HTTP->>Ch : publishNostrProfile()/getNostrProfileState()
Ch->>Bus : publishProfile()/getProfileState()
Bus->>Pool : publish(kind : 0)
Pool->>Relay : 发布个人资料
```

图表来源
- [channel.ts](file://extensions/nostr/src/channel.ts#L187-L285)
- [nostr-bus.ts](file://extensions/nostr/src/nostr-bus.ts#L321-L589)
- [nostr-profile-http.ts](file://extensions/nostr/src/nostr-profile-http.ts#L394-L491)

## 详细组件分析

### 公私钥管理与地址格式
- 私钥支持 nsec（bech32）与十六进制两种格式，自动校验并派生公钥
- 公钥支持 npub 与十六进制输入，统一归一化为十六进制以便内部使用
- 公钥工具函数提供 hex/npub 互转与有效性校验

```mermaid
flowchart TD
Start(["开始"]) --> Parse["解析私钥字符串"]
Parse --> IsNsec{"是否 nsec 格式?"}
IsNsec --> |是| Decode["解码为 Uint8Array"]
IsNsec --> |否| IsHex{"是否 64 字符十六进制?"}
IsHex --> |是| ToBytes["转换为 Uint8Array"]
IsHex --> |否| Error["抛出错误"]
Decode --> Derive["计算公钥"]
ToBytes --> Derive
Derive --> Done(["完成"])
Error --> Done
```

图表来源
- [nostr-bus.ts](file://extensions/nostr/src/nostr-bus.ts#L281-L312)
- [types.ts](file://extensions/nostr/src/types.ts#L88-L95)

章节来源
- [nostr-bus.ts](file://extensions/nostr/src/nostr-bus.ts#L281-L312)
- [types.ts](file://extensions/nostr/src/types.ts#L88-L95)

### 事件签名与验证、去重与过滤
- 订阅阶段使用 kinds=[4] 与目标公钥过滤，避免解密无关事件
- 接收事件后先做去重（seen 追踪器 + inflight 集合），再进行签名验证
- 自消息环路防护：若事件来自自身公钥则丢弃
- 时间戳过滤：丢弃早于 since 的事件，容忍中继延迟
- p-tag 快速过滤：在解密前检查目标公钥标签，避免不必要的开销

```mermaid
flowchart TD
Rcv(["接收事件"]) --> Dedup["去重检查(内存/飞行中)"]
Dedup --> Loop{"是否自消息?"}
Loop --> |是| DropSelf["丢弃"]
Loop --> |否| Stale{"是否过期?"}
Stale --> |是| DropStale["丢弃"]
Stale --> |否| Ptag{"p-tag 是否包含目标公钥?"}
Ptag --> |否| DropKind["丢弃"]
Ptag --> |是| Verify["验证签名"]
Verify --> Ok{"签名有效?"}
Ok --> |否| DropSig["丢弃"]
Ok --> |是| Decrypt["解密内容"]
Decrypt --> Done(["交付给上层处理"])
```

图表来源
- [nostr-bus.ts](file://extensions/nostr/src/nostr-bus.ts#L401-L489)

章节来源
- [nostr-bus.ts](file://extensions/nostr/src/nostr-bus.ts#L401-L489)
- [seen-tracker.ts](file://extensions/nostr/src/seen-tracker.ts#L188-L242)

### 广播机制与中继健康
- 发送流程：先加密，再签名，最后按健康度排序逐个中继尝试
- 健康度评分：基于成功率、最近性与平均延迟综合计算
- 断路器：连续失败达到阈值后打开，定时半开试探恢复
- 超时与并发：每个中继发布带超时，整体并行尝试

```mermaid
flowchart TD
Send(["发送请求"]) --> Encrypt["加密内容"]
Encrypt --> Finalize["签名事件"]
Finalize --> Sort["按健康度排序中继"]
Sort --> Try["逐个中继发布(受断路器约束)"]
Try --> Success{"成功?"}
Success --> |是| RecordOK["记录成功/延迟"]
Success --> |否| RecordFail["记录失败/延迟"]
RecordOK --> Done(["完成"])
RecordFail --> Next["尝试下一个中继"]
Next --> Try
```

图表来源
- [nostr-bus.ts](file://extensions/nostr/src/nostr-bus.ts#L598-L658)
- [nostr-bus.ts](file://extensions/nostr/src/nostr-bus.ts#L206-L272)
- [nostr-bus.ts](file://extensions/nostr/src/nostr-bus.ts#L119-L180)

章节来源
- [nostr-bus.ts](file://extensions/nostr/src/nostr-bus.ts#L598-L658)
- [nostr-bus.ts](file://extensions/nostr/src/nostr-bus.ts#L206-L272)
- [nostr-bus.ts](file://extensions/nostr/src/nostr-bus.ts#L119-L180)

### 个人资料（NIP-01 kind:0）发布与导入
- 发布：将内部配置转换为 NIP-01 内容，单调递增时间戳，多中继并行发布
- 导入：从指定中继查询最新 kind:0 事件，合并到本地配置
- HTTP 控制面：提供 GET/PUT/POST 接口，含速率限制、SSRF 防护与本地回环守卫

```mermaid
sequenceDiagram
participant Admin as "管理员"
participant HTTP as "HTTP(nostr-profile-http.ts)"
participant Ch as "通道(channel.ts)"
participant Bus as "事件总线(nostr-bus.ts)"
participant Pool as "SimplePool"
Admin->>HTTP : PUT /api/.../profile
HTTP->>HTTP : 校验/SSRF/速率限制
HTTP->>Ch : publishNostrProfile()
Ch->>Bus : publishProfile(配置)
Bus->>Pool : publish(kind : 0, 多中继)
Pool-->>Bus : 结果(success/failure)
Bus-->>Ch : 返回发布结果
Ch-->>HTTP : 成功/失败
HTTP-->>Admin : 返回结果
```

图表来源
- [nostr-profile-http.ts](file://extensions/nostr/src/nostr-profile-http.ts#L394-L491)
- [nostr-profile.ts](file://extensions/nostr/src/nostr-profile.ts#L215-L224)
- [channel.ts](file://extensions/nostr/src/channel.ts#L318-L327)

章节来源
- [nostr-profile.ts](file://extensions/nostr/src/nostr-profile.ts#L127-L224)
- [nostr-profile-http.ts](file://extensions/nostr/src/nostr-profile-http.ts#L394-L491)
- [channel.ts](file://extensions/nostr/src/channel.ts#L318-L327)

### 配置与安全策略
- 配置项：私钥、中继列表、DM 策略（pairing/allowlist/open/disabled）、允许列表、个人资料等
- DM 策略：
  - pairing：未知发送者需经配对批准
  - allowlist：仅允许列表中的公钥
  - open：公开接收（建议配合 allowFrom: ["*"]）
  - disabled：禁用 DM
- 安全建议：私钥不落盘日志；生产环境优先 allowlist；使用 HTTPS URL；定期导入与校验个人资料

章节来源
- [config-schema.ts](file://extensions/nostr/src/config-schema.ts#L59-L86)
- [channel.ts](file://extensions/nostr/src/channel.ts#L96-L113)
- [README.md](file://extensions/nostr/README.md#L62-L118)
- [nostr.md](file://docs/zh-CN/channels/nostr.md#L122-L182)

### 指标与可观测性
- 事件类指标：接收、重复、处理、拒绝原因（无效形状、错误类型、过期、签名无效、解密失败等）
- 中继类指标：连接、断开、重连、错误、消息类型、断路器状态变化
- 解密与内存指标：解密成功/失败、去重追踪器大小
- 快照：聚合统计与时间戳，便于状态报告

章节来源
- [metrics.ts](file://extensions/nostr/src/metrics.ts#L10-L136)
- [nostr-bus.ts](file://extensions/nostr/src/nostr-bus.ts#L243-L264)

## 依赖关系分析
- 外部库依赖
  - nostr-tools：事件签名/验证、加密/解密、NIP-19 编解码、SimplePool
- 内部模块耦合
  - channel.ts 依赖 types.ts、config-schema.ts、nostr-bus.ts、metrics.ts
  - nostr-bus.ts 依赖 metrics.ts、nostr-state-store.ts、seen-tracker.ts、nostr-profile.ts
  - nostr-profile-http.ts 依赖 channel.ts、nostr-profile.ts、config-schema.ts
  - index.ts 依赖 channel.ts、runtime.ts、types.ts

```mermaid
graph LR
IDX["index.ts"] --> CH["channel.ts"]
CH --> TYP["types.ts"]
CH --> CFG["config-schema.ts"]
CH --> BUS["nostr-bus.ts"]
BUS --> MET["metrics.ts"]
BUS --> ST["nostr-state-store.ts"]
BUS --> SEEN["seen-tracker.ts"]
BUS --> PROF["nostr-profile.ts"]
HTTP["nostr-profile-http.ts"] --> CH
HTTP --> PROF
HTTP --> CFG
```

图表来源
- [index.ts](file://extensions/nostr/index.ts#L1-L74)
- [channel.ts](file://extensions/nostr/src/channel.ts#L1-L345)
- [nostr-bus.ts](file://extensions/nostr/src/nostr-bus.ts#L1-L720)
- [nostr-profile-http.ts](file://extensions/nostr/src/nostr-profile-http.ts#L1-L580)

章节来源
- [index.ts](file://extensions/nostr/index.ts#L1-L74)
- [channel.ts](file://extensions/nostr/src/channel.ts#L1-L345)
- [nostr-bus.ts](file://extensions/nostr/src/nostr-bus.ts#L1-L720)
- [nostr-profile-http.ts](file://extensions/nostr/src/nostr-profile-http.ts#L1-L580)

## 性能考量
- 去重与内存
  - seen-tracker 使用 LRU + TTL，容量与 TTL 可配置，避免无限增长
  - inflight 集合防止同一事件在处理中的重复
- 订阅与过滤
  - 初始订阅使用 since 与 p-tag 过滤，减少解密与处理负担
- 发布优化
  - 健康度排序优先发布，断路器降低故障中继的影响
  - 并行发布但受超时控制，避免阻塞
- 指标驱动
  - 通过指标识别异常（断路器频繁打开、解密失败率上升、中继错误增多）

章节来源
- [seen-tracker.ts](file://extensions/nostr/src/seen-tracker.ts#L44-L290)
- [nostr-bus.ts](file://extensions/nostr/src/nostr-bus.ts#L356-L397)
- [nostr-bus.ts](file://extensions/nostr/src/nostr-bus.ts#L620-L658)
- [metrics.ts](file://extensions/nostr/src/metrics.ts#L157-L424)

## 故障排查指南
- 无法接收消息
  - 检查私钥格式与环境变量注入
  - 确认中继可连通且使用 wss://
  - 核对 enabled 未被禁用
  - 验证公钥与客户端发送地址一致
- 消息未送达
  - 检查中继健康度与断路器状态
  - 适当降低发送频率，避免触发限流
  - 查看指标中 relay.error 与断路器事件
- 个人资料发布失败
  - 确认 URL 使用 https 且非内网地址
  - 查看发布结果与失败中继
  - 通过导入功能同步现有资料
- 配置与安全
  - 生产环境启用 allowlist
  - 个人资料字段遵循 NIP-01 与格式要求

章节来源
- [README.md](file://extensions/nostr/README.md#L119-L137)
- [nostr.md](file://docs/zh-CN/channels/nostr.md#L174-L201)
- [nostr-profile-http.ts](file://extensions/nostr/src/nostr-profile-http.ts#L105-L126)
- [metrics.ts](file://extensions/nostr/src/metrics.ts#L332-L350)

## 结论
该 Nostr 集成在 OpenClaw 中提供了稳健的去中心化直聊能力：通过严格的事件过滤、签名验证与去重机制保障安全性与稳定性；借助健康度评分与断路器提升鲁棒性；通过 HTTP 控制面实现个人资料的便捷发布与导入。建议在生产环境中采用 allowlist 策略与 HTTPS 个人资料 URL，并结合指标监控持续优化中继选择与发送策略。

## 附录
- NIP 支持状态
  - NIP-01：个人资料元数据（kind:0）
  - NIP-04：加密私信（kind:4）
  - NIP-17：礼物包裹私信（计划中）
  - NIP-44：版本化加密（计划中）
- 配置与示例可参考官方文档与扩展自述文件

章节来源
- [README.md](file://extensions/nostr/README.md#L104-L111)
- [nostr.md](file://docs/zh-CN/channels/nostr.md#L174-L182)