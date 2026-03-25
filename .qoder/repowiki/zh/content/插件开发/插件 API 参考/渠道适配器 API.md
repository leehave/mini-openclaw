# 渠道适配器 API

<cite>
**本文引用的文件**   
- [load.ts](file://src/channels/plugins/outbound/load.ts)
- [registry-loader.ts](file://src/channels/plugins/registry-loader.ts)
- [types.ts](file://src/channels/plugins/types.ts)
- [types.adapters.js](file://src/channels/plugins/types.adapters.js)
- [types.core.js](file://src/channels/plugins/types.core.js)
- [cfg-threading.guard.test.ts](file://src/infra/outbound/cfg-threading.guard.test.ts)
- [bluebubbles/types.ts](file://extensions/bluebubbles/src/types.ts)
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
本文件系统化梳理 OpenClaw 的“渠道适配器 API”，面向渠道开发者，提供 ChannelMessagingAdapter、ChannelOutboundAdapter、ChannelResolverAdapter 等核心接口的规范说明，覆盖方法签名、参数要求、返回格式、错误处理策略、异步操作模式与性能优化建议，并给出消息发送、接收处理、账户管理与权限验证的实现路径与最佳实践。

## 项目结构
OpenClaw 将渠道适配器能力抽象为一组核心类型与加载机制：
- 类型与接口：在 channels/plugins/types.* 中集中导出，包含适配器接口、核心数据模型与上下文类型。
- 加载与缓存：通过 registry-loader 提供按 ChannelId 的适配器解析与缓存，避免重复加载。
- 出站专用加载：针对“仅需发送能力”的场景，提供轻量级 outbound 适配器加载入口。
- 扩展与示例：各渠道扩展（如 bluebubbles）提供配置类型与工具函数，作为实现参考。

```mermaid
graph TB
subgraph "渠道插件层"
T["types.ts<br/>导出适配器与核心类型"]
RA["registry-loader.ts<br/>按 ChannelId 解析适配器"]
OL["outbound/load.ts<br/>轻量级出站适配器加载"]
end
subgraph "运行时"
RT["运行时注册表<br/>getActivePluginRegistry()"]
CACHE["适配器缓存<br/>Map<ChannelId, 实例>"]
end
subgraph "扩展示例"
BB["bluebubbles/types.ts<br/>配置与工具函数"]
end
T --> RA
RA --> RT
RA --> CACHE
OL --> RA
BB --> T
```

**图表来源**
- [types.ts](file://src/channels/plugins/types.ts#L1-L66)
- [registry-loader.ts](file://src/channels/plugins/registry-loader.ts#L1-L36)
- [load.ts](file://src/channels/plugins/outbound/load.ts#L1-L17)
- [bluebubbles/types.ts](file://extensions/bluebubbles/src/types.ts#L1-L138)

**章节来源**
- [types.ts](file://src/channels/plugins/types.ts#L1-L66)
- [registry-loader.ts](file://src/channels/plugins/registry-loader.ts#L1-L36)
- [load.ts](file://src/channels/plugins/outbound/load.ts#L1-L17)
- [bluebubbles/types.ts](file://extensions/bluebubbles/src/types.ts#L1-L138)

## 核心组件
本节对关键适配器与核心类型进行分层说明，帮助开发者快速定位职责边界与使用方式。

- 适配器接口族
  - ChannelMessagingAdapter：负责消息的接收与处理（拉取、解析、路由、回执等）。
  - ChannelOutboundAdapter：负责消息的发送（分片、附件、目标选择、流式支持等）。
  - ChannelResolverAdapter：负责将“用户/群组标识”解析为可路由的目标对象。
  - 其他常用适配器：ChannelAuthAdapter、ChannelConfigAdapter、ChannelSetupAdapter、ChannelStatusAdapter、ChannelHeartbeatAdapter、ChannelPairingAdapter、ChannelSecurityAdapter、ChannelElevatedAdapter、ChannelGatewayAdapter、ChannelGroupAdapter、ChannelThreadingAdapter、ChannelStreamingAdapter、ChannelAgentPromptAdapter、ChannelMessageActionAdapter、ChannelMentionAdapter 等。

- 核心数据模型
  - ChannelId：渠道唯一标识。
  - ChannelMeta：渠道元信息。
  - ChannelOutboundContext/ChannelPollContext：发送与轮询上下文。
  - ChannelResolveKind/ChannelResolveResult：解析结果与类型。
  - ChannelAccountSnapshot/ChannelAccountState：账户快照与状态。
  - ChannelCapabilities：渠道能力标签集合。
  - ChannelOutboundTargetMode：发送目标模式（如单聊、群聊、多目标）。
  - ChannelPollResult：轮询结果（消息列表、状态、下一次轮询时间等）。
  - ChannelMessageActionName/ChannelMessageActionContext：消息动作名称与上下文。
  - ChannelToolSend：工具调用发送封装。
  - ChannelDirectoryEntry/ChannelDirectoryEntryKind：目录条目与类型。
  - ChannelSecurityContext/ChannelSecurityDmPolicy：安全上下文与私信策略。
  - ChannelLoginWithQrStartResult/ChannelLoginWithQrWaitResult：二维码登录流程结果。
  - ChannelLogoutContext/ChannelLogoutResult：登出上下文与结果。
  - ChannelSetupInput：安装/初始化输入。
  - ChannelStatusIssue：状态问题描述。
  - ChannelThreadingContext/ChannelThreadingToolContext：线程上下文与工具上下文。
  - ChannelAgentTool/ChannelAgentToolFactory：代理工具与工厂。
  - ChannelLogSink：日志输出目标。
  - BaseProbeResult/BaseTokenResolution：探测与令牌解析基础结构。

- 关键加载与缓存
  - createChannelRegistryLoader：通用适配器解析器，支持缓存与运行时注册表切换。
  - loadChannelOutboundAdapter：轻量级出站适配器加载入口，避免导入链路冗余。

**章节来源**
- [types.ts](file://src/channels/plugins/types.ts#L7-L63)
- [registry-loader.ts](file://src/channels/plugins/registry-loader.ts#L9-L35)
- [load.ts](file://src/channels/plugins/outbound/load.ts#L9-L17)

## 架构总览
下图展示渠道适配器在运行时的加载与调用关系，以及与扩展的关系。

```mermaid
sequenceDiagram
participant Dev as "渠道开发者"
participant Types as "types.ts"
participant Loader as "registry-loader.ts"
participant Runtime as "运行时注册表"
participant Cache as "适配器缓存"
participant Ext as "扩展(如 bluebubbles)"
Dev->>Types : 引入适配器接口与核心类型
Dev->>Loader : 调用 createChannelRegistryLoader(...)
Loader->>Runtime : 获取活动注册表
Loader->>Cache : 命中缓存？
alt 命中
Cache-->>Loader : 返回适配器实例
else 未命中
Loader->>Runtime : 查找匹配的插件注册项
Loader->>Ext : 读取插件导出的适配器
Loader->>Cache : 写入缓存
Ext-->>Loader : 返回适配器实例
end
Loader-->>Dev : 返回适配器实例
```

**图表来源**
- [types.ts](file://src/channels/plugins/types.ts#L1-L66)
- [registry-loader.ts](file://src/channels/plugins/registry-loader.ts#L15-L34)
- [bluebubbles/types.ts](file://extensions/bluebubbles/src/types.ts#L1-L138)

## 详细组件分析

### ChannelMessagingAdapter（消息收发）
- 职责
  - 拉取新消息并转换为统一的消息模型。
  - 处理消息动作（回复、编辑、删除、反应等）。
  - 维护会话上下文与历史限制。
  - 可选：支持流式响应与合并块回复。
- 方法与参数要点（示意）
  - 轮询/拉取：传入 ChannelPollContext，返回 ChannelPollResult；包含消息数组、下次轮询时间、状态标记。
  - 动作处理：传入 ChannelMessageActionContext，包含动作名与上下文数据，返回处理结果或错误。
  - 回执/已读：根据渠道能力决定是否发送已读回执。
- 返回格式
  - ChannelPollResult：包含消息列表、状态码、下一次轮询时间等。
  - 动作处理返回：布尔或带错误信息的对象。
- 错误处理
  - 对网络超时、鉴权失败、渠道限流等进行分类处理与重试策略。
  - 对不可恢复错误（如无效凭据）应返回明确错误并触发登出流程。
- 性能优化
  - 合理设置轮询间隔与批量大小。
  - 使用增量拉取与本地去重，减少重复消息处理。
  - 流式响应合并（blockStreamingCoalesce）降低往返次数。

**章节来源**
- [types.adapters.js](file://src/channels/plugins/types.adapters.js#L1-L200)
- [types.core.js](file://src/channels/plugins/types.core.js#L1-L300)

### ChannelOutboundAdapter（出站发送）
- 职责
  - 将统一消息模型转换为渠道特定格式。
  - 支持文本分片（按长度或换行）、附件上传、目标选择与多目标广播。
  - 支持流式发送与合并块回复。
- 方法与参数要点（示意）
  - 发送：传入 ChannelOutboundContext，包含目标、内容、附件、流式标志等；返回发送结果或错误。
  - 分片策略：按字符数或换行符切分；控制媒体最大尺寸与本地路径根目录白名单。
  - 目标模式：单聊、群聊、多目标；支持 handle/chat_id/chat_guid/chat_identifier 等多种解析目标。
- 返回格式
  - 发送结果：包含消息 ID、发送状态、失败原因等。
  - 错误：标准化错误对象，包含错误码与可读提示。
- 错误处理
  - 对网络异常、配额不足、媒体不合规等情况进行降级与重试。
  - 对目标不存在或无权限等错误，返回明确错误并记录上下文。
- 性能优化
  - 并发发送队列与背压控制。
  - 本地路径校验与媒体压缩策略。
  - 合并小块流式回复以减少 API 调用。

```mermaid
flowchart TD
Start(["开始发送"]) --> BuildCtx["构建 ChannelOutboundContext"]
BuildCtx --> Shard["按策略分片文本"]
Shard --> Attach["处理附件与媒体校验"]
Attach --> Target["解析目标模式"]
Target --> Send["调用渠道发送接口"]
Send --> Result{"发送成功？"}
Result --> |是| Done["返回发送结果"]
Result --> |否| Retry["重试/降级/记录错误"]
Retry --> Done
```

**图表来源**
- [types.core.js](file://src/channels/plugins/types.core.js#L200-L400)
- [load.ts](file://src/channels/plugins/outbound/load.ts#L13-L17)

**章节来源**
- [load.ts](file://src/channels/plugins/outbound/load.ts#L1-L17)
- [types.core.js](file://src/channels/plugins/types.core.js#L200-L400)

### ChannelResolverAdapter（解析器）
- 职责
  - 将用户/群组标识解析为渠道内部可识别的实体。
  - 支持多种解析类型（handle、chat_id、chat_guid、chat_identifier 等）。
- 方法与参数要点（示意）
  - 解析：传入 ChannelResolveKind 与标识，返回 ChannelResolveResult。
  - 结果：包含解析到的实体信息、是否成功、可选的错误信息。
- 返回格式
  - 成功：包含目标实体的必要字段（如 id、guid、identifier）。
  - 失败：标准化错误对象，包含原因与建议。
- 错误处理
  - 对未知标识、权限不足、渠道不支持等情况进行区分处理。
- 性能优化
  - 缓存解析结果，避免重复查询。
  - 批量解析以减少往返。

```mermaid
classDiagram
class ChannelResolverAdapter {
+resolve(kind, identifier) ChannelResolveResult
}
class ChannelResolveKind {
+CHAT_ID
+CHAT_GUID
+CHAT_IDENTIFIER
+HANDLE
}
class ChannelResolveResult {
+success : boolean
+entity : any
+error? : string
}
ChannelResolverAdapter --> ChannelResolveKind : "使用"
ChannelResolverAdapter --> ChannelResolveResult : "返回"
```

**图表来源**
- [types.adapters.js](file://src/channels/plugins/types.adapters.js#L200-L400)
- [types.core.js](file://src/channels/plugins/types.core.js#L1-L200)

**章节来源**
- [types.adapters.js](file://src/channels/plugins/types.adapters.js#L200-L400)
- [types.core.js](file://src/channels/plugins/types.core.js#L1-L200)

### ChannelAuthAdapter（鉴权）
- 职责
  - 管理渠道登录态、刷新令牌、二维码登录、登出等。
- 方法与参数要点（示意）
  - 登录：支持账号密码、二维码登录、令牌登录等。
  - 刷新：自动刷新过期令牌。
  - 登出：清理会话与本地存储。
- 返回格式
  - 登录结果：包含会话信息、二维码等待结果等。
  - 登出结果：包含清理状态与错误信息。

**章节来源**
- [types.adapters.js](file://src/channels/plugins/types.adapters.js#L400-L600)

### ChannelConfigAdapter（配置）
- 职责
  - 管理渠道配置读写、默认值、能力标签、策略开关等。
- 方法与参数要点（示意）
  - 读取：获取当前配置与能力标签。
  - 写入：允许/禁止配置写入（受策略控制）。
- 返回格式
  - 配置对象：包含能力、策略、分片参数、媒体限制等。
  - 写入结果：布尔或错误对象。

**章节来源**
- [types.adapters.js](file://src/channels/plugins/types.adapters.js#L600-L800)
- [bluebubbles/types.ts](file://extensions/bluebubbles/src/types.ts#L5-L82)

### ChannelSetupAdapter（安装/初始化）
- 职责
  - 完成渠道首次安装与初始化，收集必要参数（如服务器地址、Webhook 路径等）。
- 方法与参数要点（示意）
  - 输入：ChannelSetupInput（包含服务器地址、认证信息、策略等）。
  - 输出：初始化结果与后续步骤指引。
- 返回格式
  - 初始化结果：包含状态、下一步操作、错误信息。

**章节来源**
- [types.adapters.js](file://src/channels/plugins/types.adapters.js#L800-L1000)

### ChannelStatusAdapter（状态）
- 职责
  - 上报渠道健康状态、诊断问题、生成状态报告。
- 方法与参数要点（示意）
  - 轮询：定期检查连接、鉴权、配额等。
  - 报告：返回 ChannelStatusIssue 列表与修复建议。
- 返回格式
  - 状态：包含健康度、最近问题、修复建议。

**章节来源**
- [types.adapters.js](file://src/channels/plugins/types.adapters.js#L1000-L1200)

### ChannelHeartbeatAdapter（心跳）
- 职责
  - 维持长连接或定时心跳，检测连接存活。
- 方法与参数要点（示意）
  - 心跳：周期性发送心跳包。
  - 失败：触发重连或上报状态。

**章节来源**
- [types.adapters.js](file://src/channels/plugins/types.adapters.js#L1200-L1400)

### ChannelPairingAdapter（配对）
- 职责
  - 管理设备/账号配对流程，支持二维码配对与配对状态监控。
- 方法与参数要点（示意）
  - 开始配对：返回二维码起始结果。
  - 等待配对：轮询配对状态直至完成。
- 返回格式
  - 二维码起始结果：包含二维码数据与等待参数。
  - 等待结果：包含配对成功/失败与错误信息。

**章节来源**
- [types.adapters.js](file://src/channels/plugins/types.adapters.js#L1400-L1600)

### ChannelSecurityAdapter（安全）
- 职责
  - 管理私信策略、白名单、访问控制、敏感操作审计等。
- 方法与参数要点（示意）
  - 策略：私信策略（如仅配对用户、允许列表）。
  - 白名单：允许来源与目标的过滤。
- 返回格式
  - 策略评估结果：允许/拒绝与原因。

**章节来源**
- [types.adapters.js](file://src/channels/plugins/types.adapters.js#L1600-L1800)
- [bluebubbles/types.ts](file://extensions/bluebubbles/src/types.ts#L12-L60)

### ChannelElevatedAdapter（提升权限）
- 职责
  - 在受限环境（沙箱）中申请提升权限，执行高权限操作。
- 方法与参数要点（示意）
  - 权限申请：提交权限清单与用途说明。
  - 结果：返回授权状态与错误信息。

**章节来源**
- [types.adapters.js](file://src/channels/plugins/types.adapters.js#L1800-L2000)

### ChannelGatewayAdapter（网关）
- 职责
  - 与网关通信，注册回调、转发事件、同步状态。
- 方法与参数要点（示意）
  - 注册：注册回调与事件类型。
  - 转发：将渠道事件转发至网关。
- 返回格式
  - 注册结果：成功/失败与错误信息。

**章节来源**
- [types.adapters.js](file://src/channels/plugins/types.adapters.js#L2000-L2200)

### ChannelGroupAdapter（群组）
- 职责
  - 管理群组成员、邀请、踢人、改名等群组操作。
- 方法与参数要点（示意）
  - 成员管理：添加/移除成员。
  - 属性修改：修改群组名称与描述。
- 返回格式
  - 操作结果：成功/失败与错误信息。

**章节来源**
- [types.adapters.js](file://src/channels/plugins/types.adapters.js#L2200-L2400)

### ChannelThreadingAdapter（线程）
- 职责
  - 管理消息线程、子话题、上下文继承等。
- 方法与参数要点（示意）
  - 创建线程：基于消息创建子线程。
  - 上下文：继承父消息的上下文与历史。
- 返回格式
  - 线程上下文：包含线程 ID、上下文数据。

**章节来源**
- [types.adapters.js](file://src/channels/plugins/types.adapters.js#L2400-L2600)
- [types.core.js](file://src/channels/plugins/types.core.js#L400-L600)

### ChannelStreamingAdapter（流式）
- 职责
  - 支持流式响应与块合并，提升交互体验。
- 方法与参数要点（示意）
  - 流式发送：分块发送响应并合并。
  - 合并策略：按渠道能力与性能调整。
- 返回格式
  - 流式结果：包含块序列与最终合并结果。

**章节来源**
- [types.adapters.js](file://src/channels/plugins/types.adapters.js#L2600-L2800)
- [bluebubbles/types.ts](file://extensions/bluebubbles/src/types.ts#L45-L60)

### ChannelAgentPromptAdapter（代理提示）
- 职责
  - 提供渠道特定的代理提示词模板与上下文注入。
- 方法与参数要点（示意）
  - 模板：返回提示词模板与变量映射。
  - 注入：将上下文注入模板并生成最终提示。
- 返回格式
  - 提示结果：字符串或结构化提示对象。

**章节来源**
- [types.adapters.js](file://src/channels/plugins/types.adapters.js#L2800-L3000)

### ChannelMessageActionAdapter（消息动作）
- 职责
  - 处理消息动作（回复、编辑、删除、反应等）。
- 方法与参数要点（示意）
  - 动作：根据动作名与上下文执行相应操作。
  - 上下文：包含消息 ID、动作参数、目标等。
- 返回格式
  - 动作结果：成功/失败与错误信息。

**章节来源**
- [types.adapters.js](file://src/channels/plugins/types.adapters.js#L3000-L3200)
- [types.core.js](file://src/channels/plugins/types.core.js#L600-L800)

### ChannelMentionAdapter（提及）
- 职责
  - 处理消息中的提及（@某人），生成提及标记与解析。
- 方法与参数要点（示意）
  - 生成：将用户名映射为渠道特定的提及标记。
  - 解析：从消息中提取提及并解析为用户标识。
- 返回格式
  - 提及结果：包含标记与用户列表。

**章节来源**
- [types.adapters.js](file://src/channels/plugins/types.adapters.js#L3200-L3400)

## 依赖关系分析
- 适配器接口与核心类型由 types.ts 统一导出，便于跨模块引用。
- registry-loader.ts 通过运行时注册表解析插件导出的适配器，并维护缓存。
- outbound/load.ts 专门用于加载出站适配器，避免导入链路冗余。
- 扩展示例（如 bluebubbles）提供配置类型与工具函数，作为实现参考。

```mermaid
graph LR
Types["types.ts"] --> Adapters["适配器接口定义"]
Types --> Core["核心类型定义"]
Registry["registry-loader.ts"] --> Runtime["运行时注册表"]
Registry --> Cache["适配器缓存"]
Outbound["outbound/load.ts"] --> Registry
Blue["bluebubbles/types.ts"] --> Types
```

**图表来源**
- [types.ts](file://src/channels/plugins/types.ts#L1-L66)
- [registry-loader.ts](file://src/channels/plugins/registry-loader.ts#L1-L36)
- [load.ts](file://src/channels/plugins/outbound/load.ts#L1-L17)
- [bluebubbles/types.ts](file://extensions/bluebubbles/src/types.ts#L1-L138)

**章节来源**
- [types.ts](file://src/channels/plugins/types.ts#L1-L66)
- [registry-loader.ts](file://src/channels/plugins/registry-loader.ts#L1-L36)
- [load.ts](file://src/channels/plugins/outbound/load.ts#L1-L17)
- [bluebubbles/types.ts](file://extensions/bluebubbles/src/types.ts#L1-L138)

## 性能考虑
- 缓存与复用
  - 使用 registry-loader 的缓存机制，避免重复解析与实例化。
  - 对解析器、状态检查、配置读取等高频操作进行缓存。
- 并发与背压
  - 出站发送采用并发队列与背压控制，防止渠道限流与资源耗尽。
  - 合理设置分片大小与批量发送数量。
- 网络与超时
  - 为网络请求设置合理超时与重试策略，区分瞬时错误与永久错误。
  - 对长连接或心跳进行指数退避与自动重连。
- 资源与安全
  - 严格校验本地媒体路径与大小，避免越权访问与资源滥用。
  - 对敏感操作（如删除、踢人）增加二次确认与审计日志。

[本节为通用指导，无需具体文件分析]

## 故障排查指南
- 出站适配器入口禁用 loadConfig
  - outbound 适配器入口与内联 outbound 块禁止调用 loadConfig，以保证加载路径简洁与性能。
  - 若发现违规调用，应移至非入口位置或重构加载逻辑。
- 常见错误类型
  - 鉴权失败：检查凭据、令牌有效期与刷新逻辑。
  - 目标不存在：核对解析器返回与目标模式。
  - 媒体不合规：检查大小、类型与本地路径白名单。
  - 渠道限流：降低并发与批量，启用指数退避。
- 日志与可观测性
  - 使用 ChannelLogSink 记录关键路径与错误堆栈。
  - 对每次发送与轮询记录上下文 ID，便于追踪与复现。

**章节来源**
- [cfg-threading.guard.test.ts](file://src/infra/outbound/cfg-threading.guard.test.ts#L155-L179)

## 结论
通过统一的适配器接口与加载机制，OpenClaw 为渠道开发者提供了清晰、可扩展且高性能的实现框架。遵循本文档的接口规范、错误处理策略与性能建议，可快速实现稳定可靠的自定义渠道适配器。

[本节为总结，无需具体文件分析]

## 附录

### 接口与类型速查
- 适配器接口族：参见 types.adapters.js 中的接口定义。
- 核心类型：参见 types.core.js 中的数据模型与上下文类型。
- 示例配置：参见 bluebubbles/types.ts 中的配置与工具函数。

**章节来源**
- [types.adapters.js](file://src/channels/plugins/types.adapters.js#L1-L3400)
- [types.core.js](file://src/channels/plugins/types.core.js#L1-L800)
- [bluebubbles/types.ts](file://extensions/bluebubbles/src/types.ts#L1-L138)