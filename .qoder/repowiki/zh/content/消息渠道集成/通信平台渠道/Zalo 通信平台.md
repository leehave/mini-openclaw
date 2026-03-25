# Zalo 通信平台

<cite>
**本文引用的文件**
- [docs/channels/zalo.md](file://docs/channels/zalo.md)
- [extensions/zalo/src/api.ts](file://extensions/zalo/src/api.ts)
- [extensions/zalo/src/monitor.ts](file://extensions/zalo/src/monitor.ts)
- [extensions/zalo/src/group-access.ts](file://extensions/zalo/src/group-access.ts)
- [extensions/zalo/src/accounts.ts](file://extensions/zalo/src/accounts.ts)
- [extensions/zalo/src/token.ts](file://extensions/zalo/src/token.ts)
- [extensions/zalo/src/runtime.ts](file://extensions/zalo/src/runtime.ts)
- [extensions/zalo/src/proxy.ts](file://extensions/zalo/src/proxy.ts)
- [src/plugin-sdk/zalo.ts](file://src/plugin-sdk/zalo.ts)
- [extensions/zalouser/src/zalo-js.ts](file://extensions/zalouser/src/zalo-js.ts)
</cite>

## 目录
1. [简介](#简介)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [组件详解](#组件详解)
6. [依赖关系分析](#依赖关系分析)
7. [性能考量](#性能考量)
8. [故障排查指南](#故障排查指南)
9. [结论](#结论)
10. [附录](#附录)

## 简介
本文件面向希望在 OpenClaw 平台上集成越南主流通信应用 Zalo 的开发者与运维人员。内容覆盖：
- Zalo Bot API 的认证与消息路由（长轮询与 Webhook）
- 用户身份验证、群组管理与媒体处理
- Zalo Bot 开发要点（消息模板、快速回复、Markdown 表格渲染）
- 地区限制、合规要求与性能优化建议
- 扩展能力：Zalo 用户态会话（非 Bot API）用于语音通话、视频消息等原生特性（需独立部署与配置）

## 项目结构
Zalo 相关实现分布在以下模块：
- 文档与配置参考：docs/channels/zalo.md
- Bot API 插件实现：extensions/zalo
- 插件 SDK 接口：src/plugin-sdk/zalo.ts
- 用户态扩展（非 Bot API）：extensions/zalouser

```mermaid
graph TB
subgraph "文档与配置"
D1["docs/channels/zalo.md"]
end
subgraph "插件实现"
P1["extensions/zalo/src/api.ts"]
P2["extensions/zalo/src/monitor.ts"]
P3["extensions/zalo/src/group-access.ts"]
P4["extensions/zalo/src/accounts.ts"]
P5["extensions/zalo/src/token.ts"]
P6["extensions/zalo/src/runtime.ts"]
P7["extensions/zalo/src/proxy.ts"]
end
subgraph "插件 SDK"
S1["src/plugin-sdk/zalo.ts"]
end
subgraph "用户态扩展"
U1["extensions/zalouser/src/zalo-js.ts"]
end
D1 --> P2
P2 --> P1
P2 --> P3
P2 --> P4
P2 --> P5
P2 --> P6
P2 --> P7
P2 --> S1
S1 --> P2
U1 -. "非 Bot API 能力语音/视频等" .- P2
```

**图表来源**
- [extensions/zalo/src/monitor.ts](file://extensions/zalo/src/monitor.ts#L648-L800)
- [extensions/zalo/src/api.ts](file://extensions/zalo/src/api.ts#L1-L239)
- [extensions/zalo/src/group-access.ts](file://extensions/zalo/src/group-access.ts#L1-L49)
- [extensions/zalo/src/accounts.ts](file://extensions/zalo/src/accounts.ts#L1-L61)
- [extensions/zalo/src/token.ts](file://extensions/zalo/src/token.ts#L1-L98)
- [extensions/zalo/src/runtime.ts](file://extensions/zalo/src/runtime.ts#L1-L7)
- [extensions/zalo/src/proxy.ts](file://extensions/zalo/src/proxy.ts#L1-L25)
- [src/plugin-sdk/zalo.ts](file://src/plugin-sdk/zalo.ts#L1-L117)
- [extensions/zalouser/src/zalo-js.ts](file://extensions/zalouser/src/zalo-js.ts#L1-L800)

**章节来源**
- [docs/channels/zalo.md](file://docs/channels/zalo.md#L1-L207)
- [extensions/zalo/src/monitor.ts](file://extensions/zalo/src/monitor.ts#L648-L800)
- [extensions/zalo/src/api.ts](file://extensions/zalo/src/api.ts#L1-L239)

## 核心组件
- Zalo Bot API 客户端：封装调用、错误处理、长轮询与 Webhook 管理
- 监控器（Monitor）：负责启动模式选择、事件处理、消息路由与回复派发
- 群组访问控制：基于策略与允许列表的入站消息过滤
- 账户与令牌解析：支持环境变量、配置与文件三种令牌来源
- 运行时与代理：统一运行时上下文与可选代理请求转发
- 插件 SDK：提供配对、分组策略、去重、速率限制、Webhook 请求守卫等通用能力

**章节来源**
- [extensions/zalo/src/api.ts](file://extensions/zalo/src/api.ts#L101-L140)
- [extensions/zalo/src/monitor.ts](file://extensions/zalo/src/monitor.ts#L648-L800)
- [extensions/zalo/src/group-access.ts](file://extensions/zalo/src/group-access.ts#L18-L49)
- [extensions/zalo/src/accounts.ts](file://extensions/zalo/src/accounts.ts#L30-L61)
- [extensions/zalo/src/token.ts](file://extensions/zalo/src/token.ts#L24-L98)
- [extensions/zalo/src/runtime.ts](file://extensions/zalo/src/runtime.ts#L4-L7)
- [extensions/zalo/src/proxy.ts](file://extensions/zalo/src/proxy.ts#L7-L25)
- [src/plugin-sdk/zalo.ts](file://src/plugin-sdk/zalo.ts#L1-L117)

## 架构总览
Zalo 插件通过两种模式接收消息：
- 长轮询：无需公网地址，适合开发与小规模使用
- Webhook：需要 HTTPS、带签名头，适合生产环境

消息从 API 层进入监控器，经过鉴权与路由后交由回复派发器输出。

```mermaid
sequenceDiagram
participant Zalo as "Zalo Bot 平台"
participant API as "Zalo API 客户端"
participant Mon as "Zalo 监控器"
participant Pipe as "消息处理管线"
participant Reply as "回复派发器"
alt Webhook 模式
Zalo->>Mon : "HTTP 请求 (X-Bot-Api-Secret-Token)"
Mon->>Mon : "校验签名/去重/限流"
Mon->>Pipe : "分发更新"
else 长轮询模式
Mon->>API : "getUpdates(timeout)"
API-->>Mon : "单条更新"
Mon->>Pipe : "分发更新"
end
Pipe->>Pipe : "鉴权/群组策略/会话构建"
Pipe->>Reply : "生成回复负载"
Reply->>API : "sendMessage/sendPhoto"
API-->>Reply : "发送结果"
Reply-->>Mon : "记录出站时间戳"
```

**图表来源**
- [extensions/zalo/src/api.ts](file://extensions/zalo/src/api.ts#L194-L238)
- [extensions/zalo/src/monitor.ts](file://extensions/zalo/src/monitor.ts#L133-L150)
- [extensions/zalo/src/monitor.ts](file://extensions/zalo/src/monitor.ts#L218-L262)
- [extensions/zalo/src/monitor.ts](file://extensions/zalo/src/monitor.ts#L604-L646)

## 组件详解

### API 客户端与错误模型
- 封装 Zalo Bot API 基址与方法调用，统一返回体结构
- 错误类型区分轮询超时与其他错误
- 支持自定义 fetcher（便于代理或测试）

```mermaid
classDiagram
class ZaloApiError {
+errorCode : number
+description : string
+isPollingTimeout() : boolean
}
class ZaloApiClient {
+callZaloApi(method, token, body, options) : Promise
+getMe(token, timeoutMs?, fetcher?) : Promise
+sendMessage(token, params, fetcher?) : Promise
+sendPhoto(token, params, fetcher?) : Promise
+sendChatAction(token, params, fetcher?, timeoutMs?) : Promise
+getUpdates(token, params?, fetcher?) : Promise
+setWebhook(token, params, fetcher?) : Promise
+deleteWebhook(token, fetcher?, timeoutMs?) : Promise
+getWebhookInfo(token, fetcher?) : Promise
}
ZaloApiClient --> ZaloApiError : "抛出/识别"
```

**图表来源**
- [extensions/zalo/src/api.ts](file://extensions/zalo/src/api.ts#L82-L140)
- [extensions/zalo/src/api.ts](file://extensions/zalo/src/api.ts#L145-L238)

**章节来源**
- [extensions/zalo/src/api.ts](file://extensions/zalo/src/api.ts#L101-L140)
- [extensions/zalo/src/api.ts](file://extensions/zalo/src/api.ts#L194-L238)

### 监控器与消息处理流水线
- 启动模式：根据配置选择 Webhook 或长轮询；互斥
- Webhook：注册路由、校验签名、去重、限流
- 长轮询：循环拉取单条更新，忽略轮询超时
- 入站消息：文本/图片；图片下载并保存为本地媒体
- 出站消息：优先发送媒体（带标题），否则按 2000 字符切片发送
- 会话与配对：支持“配对”、“白名单”、“开放”策略

```mermaid
flowchart TD
Start(["开始"]) --> Mode{"选择模式"}
Mode --> |Webhook| WHook["设置 Webhook<br/>注册路由/校验签名"]
Mode --> |Polling| Poll["长轮询 getUpdates"]
WHook --> Recv["接收事件"]
Poll --> Recv
Recv --> Parse["解析更新/消息"]
Parse --> Type{"消息类型"}
Type --> |文本| Text["文本处理"]
Type --> |图片| Img["下载/保存媒体"]
Type --> |贴图/不支持| Log["记录但跳过"]
Text --> Route["鉴权/群组策略/会话构建"]
Img --> Route
Log --> End
Route --> Reply["回复派发器"]
Reply --> Deliver{"有媒体？"}
Deliver --> |是| SendImg["sendPhoto(带标题)"]
Deliver --> |否| Chunk["按 2000 字符切片"]
SendImg --> Done["记录出站时间戳"]
Chunk --> Done
Done --> End(["结束"])
```

**图表来源**
- [extensions/zalo/src/monitor.ts](file://extensions/zalo/src/monitor.ts#L648-L800)
- [extensions/zalo/src/monitor.ts](file://extensions/zalo/src/monitor.ts#L218-L262)
- [extensions/zalo/src/monitor.ts](file://extensions/zalo/src/monitor.ts#L294-L340)
- [extensions/zalo/src/monitor.ts](file://extensions/zalo/src/monitor.ts#L604-L646)

**章节来源**
- [extensions/zalo/src/monitor.ts](file://extensions/zalo/src/monitor.ts#L152-L216)
- [extensions/zalo/src/monitor.ts](file://extensions/zalo/src/monitor.ts#L218-L262)
- [extensions/zalo/src/monitor.ts](file://extensions/zalo/src/monitor.ts#L294-L340)
- [extensions/zalo/src/monitor.ts](file://extensions/zalo/src/monitor.ts#L604-L646)

### 群组访问控制
- 支持策略：开放、白名单、禁用
- 默认行为：未显式配置时采用“白名单”
- 发送者 ID 规范化：自动去除前缀（如 zalo:、zl:）
- 运行时策略回退：当未配置 provider 时应用默认策略并告警一次

```mermaid
flowchart TD
GStart["收到群组消息"] --> Policy{"已配置策略？"}
Policy --> |否| Fallback["应用默认策略白名单"]
Policy --> |是| UseCfg["使用配置策略"]
Fallback --> AllowList{"允许列表为空？"}
UseCfg --> AllowList
AllowList --> |是| Drop["丢弃无 sender 允许列表"]
AllowList --> |否| Check["检查 sender 是否在允许列表"]
Check --> |否| Drop
Check --> |是| Pass["放行"]
```

**图表来源**
- [extensions/zalo/src/group-access.ts](file://extensions/zalo/src/group-access.ts#L18-L49)

**章节来源**
- [extensions/zalo/src/group-access.ts](file://extensions/zalo/src/group-access.ts#L1-L49)

### 账户与令牌解析
- 支持多账户：channels.zalo.accounts.<id>
- 令牌来源优先级：配置 > 配置文件 > 环境变量（仅默认账户）
- 支持密钥引用解析（可选保留未解析状态）

```mermaid
flowchart TD
AStart["解析账户与令牌"] --> Acc["定位账户配置"]
Acc --> Source{"存在 botToken？"}
Source --> |是| Cfg["读取配置令牌"]
Source --> |否| File["读取 tokenFile"]
Cfg --> Done
File --> Done
Source --> |否| Base["回退到基础配置"]
Base --> Source2{"存在 botToken？"}
Source2 --> |是| Cfg2["读取配置令牌"]
Source2 --> |否| Env["读取环境变量默认账户"]
Cfg2 --> Done
Env --> Done
Done --> End["完成"]
```

**图表来源**
- [extensions/zalo/src/accounts.ts](file://extensions/zalo/src/accounts.ts#L30-L54)
- [extensions/zalo/src/token.ts](file://extensions/zalo/src/token.ts#L24-L98)

**章节来源**
- [extensions/zalo/src/accounts.ts](file://extensions/zalo/src/accounts.ts#L1-L61)
- [extensions/zalo/src/token.ts](file://extensions/zalo/src/token.ts#L1-L98)

### 运行时与代理
- 运行时存储：全局获取/设置插件运行时上下文
- 代理：基于 undici 的 ProxyAgent 缓存，按代理 URL 复用

**章节来源**
- [extensions/zalo/src/runtime.ts](file://extensions/zalo/src/runtime.ts#L1-L7)
- [extensions/zalo/src/proxy.ts](file://extensions/zalo/src/proxy.ts#L1-L25)

### 插件 SDK 能力
- 提供配对、命令授权、Markdown 表格模式、去重缓存、速率限制、Webhook 请求守卫等通用工具
- 作为扩展层与核心逻辑的桥梁

**章节来源**
- [src/plugin-sdk/zalo.ts](file://src/plugin-sdk/zalo.ts#L1-L117)

### Zalo 用户态扩展（非 Bot API）
- 支持二维码登录、凭据持久化、监听器生命周期管理
- 群组信息分批获取、上下文缓存、提及解析、命令体剥离
- 上传媒体、语音播放 URL 构造、会话恢复与失效处理
- 适用于原生特性（如语音通话、视频消息）的用户态会话

**章节来源**
- [extensions/zalouser/src/zalo-js.ts](file://extensions/zalouser/src/zalo-js.ts#L1-L800)

## 依赖关系分析
- 监控器依赖 API 客户端进行远端调用
- 监控器依赖群组访问控制与账户解析模块
- 监控器依赖插件 SDK 提供的通用能力（配对、路由、回复、速率限制等）
- 代理模块为 API 客户端提供可选的网络层封装

```mermaid
graph LR
Mon["monitor.ts"] --> API["api.ts"]
Mon --> GA["group-access.ts"]
Mon --> ACC["accounts.ts"]
Mon --> TOK["token.ts"]
Mon --> RUN["runtime.ts"]
Mon --> PRX["proxy.ts"]
Mon --> SDK["plugin-sdk/zalo.ts"]
```

**图表来源**
- [extensions/zalo/src/monitor.ts](file://extensions/zalo/src/monitor.ts#L1-L52)
- [extensions/zalo/src/api.ts](file://extensions/zalo/src/api.ts#L1-L10)
- [extensions/zalo/src/group-access.ts](file://extensions/zalo/src/group-access.ts#L1-L7)
- [extensions/zalo/src/accounts.ts](file://extensions/zalo/src/accounts.ts#L1-L5)
- [extensions/zalo/src/token.ts](file://extensions/zalo/src/token.ts#L1-L5)
- [extensions/zalo/src/runtime.ts](file://extensions/zalo/src/runtime.ts#L1-L7)
- [extensions/zalo/src/proxy.ts](file://extensions/zalo/src/proxy.ts#L1-L4)
- [src/plugin-sdk/zalo.ts](file://src/plugin-sdk/zalo.ts#L1-L117)

**章节来源**
- [extensions/zalo/src/monitor.ts](file://extensions/zalo/src/monitor.ts#L1-L52)

## 性能考量
- 长轮询超时：忽略 408（无更新），避免频繁重试
- 出站速率：Webhook 模式下内置速率限制与异常追踪
- 文本切片：按 2000 字符切片发送，避免 API 限制
- 媒体处理：下载上限受 mediaMaxMb 控制，默认 5MB
- 代理复用：按代理 URL 缓存 ProxyAgent，降低连接开销

**章节来源**
- [extensions/zalo/src/api.ts](file://extensions/zalo/src/api.ts#L92-L96)
- [extensions/zalo/src/monitor.ts](file://extensions/zalo/src/monitor.ts#L604-L646)
- [extensions/zalo/src/proxy.ts](file://extensions/zalo/src/proxy.ts#L5-L25)
- [docs/channels/zalo.md](file://docs/channels/zalo.md#L93-L98)

## 故障排查指南
- Bot 无响应
  - 使用探针检查令牌有效性
  - 确认发送者已被批准（配对或 allowFrom）
  - 查看网关日志
- Webhook 未接收事件
  - 确保 webhookUrl 使用 HTTPS
  - 校验 secret 长度（8-256）
  - 确认网关 HTTP 可达且路径正确
  - 确认未同时运行长轮询（二者互斥）
- 群组消息被拒
  - 检查 groupPolicy 与 groupAllowFrom
  - 未配置 provider 时默认走“白名单”策略

**章节来源**
- [docs/channels/zalo.md](file://docs/channels/zalo.md#L159-L173)
- [extensions/zalo/src/monitor.ts](file://extensions/zalo/src/monitor.ts#L687-L701)

## 结论
Zalo 插件在 OpenClaw 中提供了稳定的消息入口与回复通道，具备灵活的接入模式（长轮询/Webhook）、完善的鉴权与群组策略、以及可扩展的回复与媒体处理能力。对于需要原生特性（如语音通话、视频消息）的场景，可结合用户态扩展进行部署与维护。

## 附录

### 配置参考（节选）
- channels.zalo.enabled：启用/禁用
- channels.zalo.botToken/tokenFile：令牌来源
- channels.zalo.dmPolicy：配对/白名单/开放/禁用
- channels.zalo.allowFrom/groupAllowFrom：发送者白名单
- channels.zalo.groupPolicy：开放/白名单/禁用
- channels.zalo.mediaMaxMb：媒体大小上限（MB）
- channels.zalo.webhookUrl/webhookSecret/webhookPath：Webhook 配置
- channels.zalo.proxy：API 请求代理

**章节来源**
- [docs/channels/zalo.md](file://docs/channels/zalo.md#L174-L207)

### 地区限制与合规
- Webhook 必须使用 HTTPS
- Webhook 事件携带签名头，需进行校验
- 建议在生产环境启用 Webhook 并配置强口令
- 媒体下载与上传受大小限制，避免滥用

**章节来源**
- [docs/channels/zalo.md](file://docs/channels/zalo.md#L120-L131)
- [extensions/zalo/src/monitor.ts](file://extensions/zalo/src/monitor.ts#L687-L701)