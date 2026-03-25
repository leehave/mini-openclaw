# LINE 通信平台

<cite>
**本文档引用的文件**
- [docs/channels/line.md](file://docs/channels/line.md)
- [src/line/webhook.ts](file://src/line/webhook.ts)
- [src/line/signature.ts](file://src/line/signature.ts)
- [src/line/webhook-utils.ts](file://src/line/webhook-utils.ts)
- [src/line/bot.ts](file://src/line/bot.ts)
- [src/line/bot-handlers.ts](file://src/line/bot-handlers.ts)
- [src/line/send.ts](file://src/line/send.ts)
- [src/line/rich-menu.ts](file://src/line/rich-menu.ts)
- [src/line/template-messages.ts](file://src/line/template-messages.ts)
- [src/line/flex-templates.ts](file://src/line/flex-templates.ts)
- [src/line/config-schema.ts](file://src/line/config-schema.ts)
- [src/line/probe.ts](file://src/line/probe.ts)
- [src/line/monitor.ts](file://src/line/monitor.ts)
- [extensions/line/src/channel.ts](file://extensions/line/src/channel.ts)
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
本文件面向需要在 OpenClaw 平台上集成 LINE Messaging API 的开发者，系统性阐述 LINE 插件的实现与使用方法，包括：
- OAuth 与 Webhook 配置
- 消息处理流程（含媒体下载、富文本、模板消息）
- 用户认证与访问控制（DM/群组）
- Rich Menu、Message Sticker、Carousel Template 等 LINE 特有功能
- 最佳实践（消息回执、用户状态管理、多媒体处理）
- 速率限制与错误处理策略

## 项目结构
OpenClaw 将 LINE 集成以“插件”形式提供，核心逻辑位于 src/line 目录，文档位于 docs/channels/line.md，扩展适配位于 extensions/line。

```mermaid
graph TB
subgraph "LINE 插件核心"
WEBHOOK["Webhook 中间件<br/>签名验证/请求解析"]
HANDLERS["事件处理器<br/>消息/关注/离开/回传"]
SEND["发送模块<br/>回复/推送/富文本/模板"]
RICHMENU["Rich Menu 管理"]
TEMPLATES["模板消息构建器"]
FLEX["Flex 模板导出"]
CONFIG["配置校验"]
PROBE["运行时探测"]
MONITOR["运行时监控"]
end
subgraph "外部服务"
LINE_API["LINE Messaging API"]
LINE_DEV["LINE 开发者控制台"]
end
WEBHOOK --> HANDLERS
HANDLERS --> SEND
SEND --> LINE_API
RICHMENU --> LINE_API
TEMPLATES --> SEND
FLEX --> SEND
CONFIG --> HANDLERS
PROBE --> LINE_API
MONITOR --> LINE_API
LINE_DEV --> WEBHOOK
```

图表来源
- [src/line/webhook.ts](file://src/line/webhook.ts#L34-L117)
- [src/line/bot-handlers.ts](file://src/line/bot-handlers.ts#L652-L715)
- [src/line/send.ts](file://src/line/send.ts#L151-L281)
- [src/line/rich-menu.ts](file://src/line/rich-menu.ts#L82-L103)
- [src/line/template-messages.ts](file://src/line/template-messages.ts#L99-L169)
- [src/line/flex-templates.ts](file://src/line/flex-templates.ts#L1-L34)
- [src/line/config-schema.ts](file://src/line/config-schema.ts#L1-L43)
- [src/line/probe.ts](file://src/line/probe.ts#L5-L33)
- [src/line/monitor.ts](file://src/line/monitor.ts#L120-L141)

章节来源
- [docs/channels/line.md](file://docs/channels/line.md#L10-L192)
- [src/line/webhook.ts](file://src/line/webhook.ts#L1-L117)
- [src/line/bot-handlers.ts](file://src/line/bot-handlers.ts#L1-L715)
- [src/line/send.ts](file://src/line/send.ts#L1-L475)
- [src/line/rich-menu.ts](file://src/line/rich-menu.ts#L1-L103)
- [src/line/template-messages.ts](file://src/line/template-messages.ts#L89-L307)
- [src/line/flex-templates.ts](file://src/line/flex-templates.ts#L1-L34)
- [src/line/config-schema.ts](file://src/line/config-schema.ts#L1-L43)
- [src/line/probe.ts](file://src/line/probe.ts#L1-L33)
- [src/line/monitor.ts](file://src/line/monitor.ts#L84-L141)
- [extensions/line/src/channel.ts](file://extensions/line/src/channel.ts#L587-L627)

## 核心组件
- Webhook 中间件：负责接收 LINE 回调、签名验证、负载解析与响应。
- 事件处理器：按事件类型分派处理，支持消息、关注、离开、回传等。
- 发送模块：封装回复/推送消息能力，支持富文本、模板消息、快速回复、位置、图片等。
- Rich Menu：创建与批量应用 Rich Menu，支持区域动作与尺寸约束。
- 模板消息：提供 Confirm/Buttons/Carousel/Image Carousel 等模板构建器。
- Flex 模板：提供多种预设卡片与消息转换工具。
- 配置校验：基于 Zod 的配置模式定义，支持多账户与群组级覆盖。
- 运行时探测与监控：验证令牌有效性、保持加载动画、记录活动。

章节来源
- [src/line/webhook.ts](file://src/line/webhook.ts#L34-L117)
- [src/line/bot-handlers.ts](file://src/line/bot-handlers.ts#L652-L715)
- [src/line/send.ts](file://src/line/send.ts#L215-L475)
- [src/line/rich-menu.ts](file://src/line/rich-menu.ts#L82-L103)
- [src/line/template-messages.ts](file://src/line/template-messages.ts#L99-L169)
- [src/line/flex-templates.ts](file://src/line/flex-templates.ts#L1-L34)
- [src/line/config-schema.ts](file://src/line/config-schema.ts#L1-L43)
- [src/line/probe.ts](file://src/line/probe.ts#L5-L33)
- [src/line/monitor.ts](file://src/line/monitor.ts#L120-L141)

## 架构总览
下图展示从 LINE 开发者控制台到 OpenClaw 的完整回调链路与内部处理流程。

```mermaid
sequenceDiagram
participant LINE as "LINE 开发者控制台"
participant GW as "网关 Webhook 路由"
participant MW as "LINE Webhook 中间件"
participant BOT as "LINE Bot 处理器"
participant H as "事件处理器"
participant S as "发送模块"
participant API as "LINE Messaging API"
LINE->>GW : "HTTPS POST /line/webhook"
GW->>MW : "进入中间件"
MW->>MW : "读取原始体/解析JSON"
MW->>MW : "验证 X-Line-Signature"
MW->>BOT : "转发事件数组"
BOT->>H : "分派事件类型"
H->>S : "根据上下文发送/回复消息"
S->>API : "调用 Messaging API"
API-->>S : "返回结果/错误"
S-->>H : "记录活动/日志"
H-->>BOT : "完成处理"
BOT-->>MW : "返回 200 OK"
MW-->>LINE : "确认接收"
```

图表来源
- [src/line/webhook.ts](file://src/line/webhook.ts#L34-L117)
- [src/line/bot.ts](file://src/line/bot.ts#L48-L63)
- [src/line/bot-handlers.ts](file://src/line/bot-handlers.ts#L652-L715)
- [src/line/send.ts](file://src/line/send.ts#L151-L281)

章节来源
- [docs/channels/line.md](file://docs/channels/line.md#L34-L54)
- [src/line/webhook.ts](file://src/line/webhook.ts#L34-L117)
- [src/line/bot.ts](file://src/line/bot.ts#L29-L69)

## 详细组件分析

### Webhook 验证与中间件
- 支持 LINE 验证请求（空事件数组且无签名头）直接返回 200。
- 使用 SHA256-HMAC 对原始请求体进行签名验证，采用常量时间比较防止时序攻击。
- 解析 JSON 负载失败或缺少必要字段时返回 4xx 错误。
- 对于非验证请求，必须提供有效的 X-Line-Signature。

```mermaid
flowchart TD
Start(["进入中间件"]) --> ReadBody["读取原始请求体"]
ReadBody --> HasSig{"存在 X-Line-Signature?"}
HasSig --> |否| VerifyReq{"是否为验证请求(空事件)?"}
VerifyReq --> |是| Return200["返回 200 OK"]
VerifyReq --> |否| Err400a["返回 400 缺少签名"]
HasSig --> |是| ParseBody["解析 JSON 负载"]
ParseBody --> ValidBody{"负载有效?"}
ValidBody --> |否| Err400b["返回 400 无效负载"]
ValidBody --> |是| ValidateSig["HMAC-SHA256 验证签名"]
ValidateSig --> SigOK{"签名通过?"}
SigOK --> |否| Err401["返回 401 签名无效"]
SigOK --> |是| Events{"事件数组非空?"}
Events --> |是| OnEvents["调用事件回调"]
Events --> |否| Return200
OnEvents --> Return200
```

图表来源
- [src/line/webhook.ts](file://src/line/webhook.ts#L34-L117)
- [src/line/signature.ts](file://src/line/signature.ts#L3-L18)
- [src/line/webhook-utils.ts](file://src/line/webhook-utils.ts#L3-L16)

章节来源
- [src/line/webhook.ts](file://src/line/webhook.ts#L34-L117)
- [src/line/signature.ts](file://src/line/signature.ts#L1-L19)
- [src/line/webhook-utils.ts](file://src/line/webhook-utils.ts#L1-L16)

### 事件处理与访问控制
- 按事件类型分派：消息、关注、离开、回传等。
- 支持重放检测与去重缓存，避免重复处理与并发冲突。
- DM 与群组访问控制：
  - DM 策略：open/allowlist/pairing/disabled，默认 pairing。
  - 群组策略：open/allowlist/disabled，默认 allowlist。
  - 支持允许列表与群组级覆盖。
- 群组消息可配置是否必须 @ 机器人或 @All 才触发处理。
- 命令授权：结合访问组与控制命令识别，支持提及模式匹配。

```mermaid
flowchart TD
Evt["收到事件"] --> Replay{"重放检测"}
Replay --> |跳过| Done["结束"]
Replay --> |处理| Type{"事件类型"}
Type --> |消息| Msg["消息处理"]
Type --> |关注/离开| Life["生命周期事件"]
Type --> |回传| Postback["回传处理"]
Msg --> Policy{"DM/群组策略检查"}
Policy --> Allowed{"允许?"}
Allowed --> |否| Pairing{"配对/忽略/拒绝"}
Allowed --> |是| Mention{"群组@要求?"}
Mention --> |不满足| Pending["记录待处理历史"]
Mention --> |满足| Media["下载媒体(可选)"]
Media --> Ctx["构建消息上下文"]
Ctx --> Handler["调用业务处理器 onMessage"]
Handler --> Done
Life --> Done
Postback --> Policy
```

图表来源
- [src/line/bot-handlers.ts](file://src/line/bot-handlers.ts#L652-L715)
- [src/line/bot-handlers.ts](file://src/line/bot-handlers.ts#L286-L419)
- [src/line/bot-handlers.ts](file://src/line/bot-handlers.ts#L484-L599)

章节来源
- [src/line/bot-handlers.ts](file://src/line/bot-handlers.ts#L652-L715)
- [src/line/bot-handlers.ts](file://src/line/bot-handlers.ts#L286-L419)
- [src/line/bot-handlers.ts](file://src/line/bot-handlers.ts#L484-L599)

### 消息发送与富媒体
- 支持回复与推送两种方式；回复用于响应事件，推送用于主动消息。
- 文本消息自动分片（默认 5000 字符），Markdown 转换为 Flex 卡片。
- 快速回复按钮最多 13 个，标签最多 20 字符。
- 位置消息、图片消息、Flex 消息、模板消息均受 LINE 限制约束。
- 用户资料缓存（5 分钟 TTL），加载动画持续最多 20 秒。

```mermaid
classDiagram
class SendModule {
+sendMessageLine(to, text, opts)
+pushMessageLine(to, text, opts)
+replyMessageLine(replyToken, messages, opts)
+pushMessagesLine(to, messages, opts)
+pushImageMessage(to, url, preview?, opts)
+pushLocationMessage(to, loc, opts)
+pushFlexMessage(to, altText, contents, opts)
+pushTemplateMessage(to, template, opts)
+pushTextMessageWithQuickReplies(to, text, labels, opts)
+showLoadingAnimation(chatId, opts)
+getUserProfile(userId, opts)
+getUserDisplayName(userId, opts)
}
class FlexTemplates {
+toFlexMessage(...)
+createInfoCard(...)
+createCarousel(...)
+createMediaPlayerCard(...)
}
class TemplateBuilders {
+createTemplateCarousel(columns, options)
+createCarouselColumn(params)
+createImageCarousel(columns, altText?)
+buildTemplateMessageFromPayload(payload)
}
SendModule --> FlexTemplates : "使用"
SendModule --> TemplateBuilders : "使用"
```

图表来源
- [src/line/send.ts](file://src/line/send.ts#L215-L475)
- [src/line/flex-templates.ts](file://src/line/flex-templates.ts#L1-L34)
- [src/line/template-messages.ts](file://src/line/template-messages.ts#L99-L169)

章节来源
- [src/line/send.ts](file://src/line/send.ts#L215-L475)
- [src/line/flex-templates.ts](file://src/line/flex-templates.ts#L1-L34)
- [src/line/template-messages.ts](file://src/line/template-messages.ts#L99-L169)

### Rich Menu 与模板消息
- Rich Menu 创建：支持尺寸、聊天栏文字、区域动作（URI/Postback/Message/DateTimePicker）。
- 模板消息：Confirm/Buttons/Carousel/Image Carousel，带长度与数量限制。
- 模板消息从 ReplyPayload 转换：根据数据类型自动选择 URI/Postback/Message 动作。

```mermaid
flowchart TD
RM["创建 Rich Menu"] --> Size["设置尺寸/聊天栏文字"]
Size --> Areas["定义区域与动作"]
Areas --> Create["调用 Messaging API 创建"]
Create --> Apply["批量应用到用户(分批)"]
Tpl["构建模板消息"] --> Type{"模板类型"}
Type --> |Confirm| Confirm["构造确认模板"]
Type --> |Buttons| Buttons["构造按钮模板"]
Type --> |Carousel| Carousel["构造轮播模板"]
Type --> |ImageCarousel| ImgCarousel["构造图片轮播模板"]
Confirm --> Send["发送至 LINE"]
Buttons --> Send
Carousel --> Send
ImgCarousel --> Send
```

图表来源
- [src/line/rich-menu.ts](file://src/line/rich-menu.ts#L82-L103)
- [src/line/template-messages.ts](file://src/line/template-messages.ts#L99-L169)
- [src/line/template-messages.ts](file://src/line/template-messages.ts#L292-L307)

章节来源
- [src/line/rich-menu.ts](file://src/line/rich-menu.ts#L1-L103)
- [src/line/template-messages.ts](file://src/line/template-messages.ts#L89-L307)

### 配置与运行时
- 配置模式：支持单账户与多账户、全局与群组级覆盖、策略与限额。
- 运行时探测：通过 getBotInfo 验证令牌有效性与基本信息。
- 运行时监控：启动时校验令牌与密钥，保持加载动画，记录通道活动。

```mermaid
graph LR
CFG["配置模式(Zod)"] --> RESOLVE["解析账户/群组配置"]
RESOLVE --> PROBE["探测 Bot 信息"]
PROBE --> MON["监控运行状态"]
MON --> ACT["记录通道活动"]
```

图表来源
- [src/line/config-schema.ts](file://src/line/config-schema.ts#L1-L43)
- [src/line/probe.ts](file://src/line/probe.ts#L5-L33)
- [src/line/monitor.ts](file://src/line/monitor.ts#L120-L141)
- [extensions/line/src/channel.ts](file://extensions/line/src/channel.ts#L587-L627)

章节来源
- [src/line/config-schema.ts](file://src/line/config-schema.ts#L1-L43)
- [src/line/probe.ts](file://src/line/probe.ts#L1-L33)
- [src/line/monitor.ts](file://src/line/monitor.ts#L84-L141)
- [extensions/line/src/channel.ts](file://extensions/line/src/channel.ts#L587-L627)

## 依赖关系分析
- 内部依赖：webhook → bot → bot-handlers → send；模板与 Flex 作为 send 的上游工具。
- 外部依赖：@line/bot-sdk（消息 API 客户端）、Node crypto（签名验证）。
- 配置与运行时：Zod 校验、运行时环境、通道活动记录。

```mermaid
graph TB
WEBHOOK["webhook.ts"] --> SIGN["signature.ts"]
WEBHOOK --> UTILS["webhook-utils.ts"]
WEBHOOK --> BOT["bot.ts"]
BOT --> HANDLERS["bot-handlers.ts"]
HANDLERS --> SEND["send.ts"]
SEND --> FLEX["flex-templates.ts"]
SEND --> TPL["template-messages.ts"]
HANDLERS --> DOWNLOAD["download.ts"]
HANDLERS --> GROUPCFG["group-keys.ts"]
HANDLERS --> ACCESS["bot-access.ts"]
HANDLERS --> CTX["bot-message-context.ts"]
SEND --> ACCOUNTS["accounts.ts"]
SEND --> TOKEN["channel-access-token.ts"]
CONFIG["config-schema.ts"] --> HANDLERS
CONFIG --> SEND
PROBE["probe.ts"] --> SEND
MON["monitor.ts"] --> WEBHOOK
```

图表来源
- [src/line/webhook.ts](file://src/line/webhook.ts#L1-L117)
- [src/line/bot.ts](file://src/line/bot.ts#L1-L84)
- [src/line/bot-handlers.ts](file://src/line/bot-handlers.ts#L1-L715)
- [src/line/send.ts](file://src/line/send.ts#L1-L475)
- [src/line/flex-templates.ts](file://src/line/flex-templates.ts#L1-L34)
- [src/line/template-messages.ts](file://src/line/template-messages.ts#L89-L307)
- [src/line/config-schema.ts](file://src/line/config-schema.ts#L1-L43)
- [src/line/probe.ts](file://src/line/probe.ts#L1-L33)
- [src/line/monitor.ts](file://src/line/monitor.ts#L120-L141)

章节来源
- [src/line/webhook.ts](file://src/line/webhook.ts#L1-L117)
- [src/line/bot.ts](file://src/line/bot.ts#L1-L84)
- [src/line/bot-handlers.ts](file://src/line/bot-handlers.ts#L1-L715)
- [src/line/send.ts](file://src/line/send.ts#L1-L475)
- [src/line/flex-templates.ts](file://src/line/flex-templates.ts#L1-L34)
- [src/line/template-messages.ts](file://src/line/template-messages.ts#L89-L307)
- [src/line/config-schema.ts](file://src/line/config-schema.ts#L1-L43)
- [src/line/probe.ts](file://src/line/probe.ts#L1-L33)
- [src/line/monitor.ts](file://src/line/monitor.ts#L120-L141)

## 性能考虑
- 重放缓存：维护事件去重与飞行中事件映射，定期修剪，避免重复处理与内存膨胀。
- 媒体下载：按账户配置的最大字节数限制，超限则记录警告并继续处理。
- 用户资料缓存：5 分钟 TTL，减少频繁查询。
- 加载动画：周期性触发，最长 20 秒，提升用户体验。
- 群组历史：记录待处理消息，避免重复存储与无意义回放。

章节来源
- [src/line/bot-handlers.ts](file://src/line/bot-handlers.ts#L83-L119)
- [src/line/bot-handlers.ts](file://src/line/bot-handlers.ts#L220-L223)
- [src/line/send.ts](file://src/line/send.ts#L21-L27)
- [src/line/send.ts](file://src/line/send.ts#L408-L424)
- [src/line/bot-handlers.ts](file://src/line/bot-handlers.ts#L528-L546)

## 故障排除指南
- Webhook 验证失败：确保使用 HTTPS、签名密钥与控制台一致、路径与配置一致。
- 无入站事件：核对 webhookPath 与网关可达性。
- 媒体下载错误：提高 mediaMaxMb 配置上限。
- 签名验证失败：检查 X-Line-Signature 是否存在、原始体是否完整、签名算法是否正确。
- 运行时探测失败：检查 channelAccessToken 是否为空或过期。

章节来源
- [docs/channels/line.md](file://docs/channels/line.md#L184-L192)
- [src/line/webhook.ts](file://src/line/webhook.ts#L48-L67)
- [src/line/probe.ts](file://src/line/probe.ts#L5-L33)

## 结论
OpenClaw 的 LINE 插件提供了完整的 Webhook 接收、签名验证、事件分派与消息发送能力，并针对 LINE 的特性（Rich Menu、模板消息、Flex 卡片、快速回复、位置、媒体）进行了深度封装。通过严格的访问控制、重放保护与运行时监控，确保在生产环境中的稳定性与安全性。建议在部署前完成开发者控制台配置与本地验证，合理设置策略与限额，并结合监控与日志进行持续运维。

## 附录

### OAuth 与 Webhook 设置要点
- 在 LINE 开发者控制台创建 Messaging API Channel，复制 Channel Access Token 与 Channel Secret。
- 启用 Webhook 并设置 HTTPS 网关地址（默认 /line/webhook，可自定义）。
- 确保网关可被公网访问，且证书有效。

章节来源
- [docs/channels/line.md](file://docs/channels/line.md#L34-L54)

### 配置项概览
- 全局与账户级配置：启用开关、令牌/密钥来源、策略、限额、Webhook 路径、群组覆盖。
- 群组策略：允许列表、是否必须 @、系统提示词、技能列表等。

章节来源
- [src/line/config-schema.ts](file://src/line/config-schema.ts#L1-L43)
- [docs/channels/line.md](file://docs/channels/line.md#L55-L106)

### 消息类型与限制
- 文本：默认分片上限 5000 字符。
- 快速回复：最多 13 个，标签最多 20 字符。
- 位置：标题/地址各 100 字符。
- Flex：altText 最多 400 字符。
- 模板：轮播最多 10 列，每列最多 3 个动作。

章节来源
- [docs/channels/line.md](file://docs/channels/line.md#L133-L141)
- [src/line/send.ts](file://src/line/send.ts#L380-L403)
- [src/line/send.ts](file://src/line/send.ts#L113-L126)
- [src/line/send.ts](file://src/line/send.ts#L335-L344)
- [src/line/template-messages.ts](file://src/line/template-messages.ts#L107-L118)
- [src/line/template-messages.ts](file://src/line/template-messages.ts#L131-L139)

### 最佳实践
- 使用配对策略管理未知发送者，逐步放行。
- 合理设置群组 @ 要求，避免噪音。
- 对长文本与复杂格式使用 Flex 卡片。
- 控制媒体大小与类型，避免超限。
- 使用加载动画提升交互体验，注意兼容性。

章节来源
- [docs/channels/line.md](file://docs/channels/line.md#L108-L141)
- [src/line/send.ts](file://src/line/send.ts#L408-L424)