# Discord 渠道

<cite>
**本文引用的文件**
- [docs/channels/discord.md](file://docs/channels/discord.md)
- [extensions/discord/index.ts](file://extensions/discord/index.ts)
- [extensions/discord/package.json](file://extensions/discord/package.json)
- [skills/discord/SKILL.md](file://skills/discord/SKILL.md)
- [src/discord/api.ts](file://src/discord/api.ts)
- [src/discord/client.ts](file://src/discord/client.ts)
- [src/discord/accounts.ts](file://src/discord/accounts.ts)
- [src/discord/token.ts](file://src/discord/token.ts)
- [src/discord/draft-stream.ts](file://src/discord/draft-stream.ts)
- [src/discord/draft-chunking.ts](file://src/discord/draft-chunking.ts)
- [src/discord/chunk.ts](file://src/discord/chunk.ts)
- [src/discord/components.ts](file://src/discord/components.ts)
- [src/discord/directory-live.ts](file://src/discord/directory-live.ts)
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
本文件系统性梳理 OpenClaw 中 Discord 渠道的集成实现，覆盖机器人认证、服务器权限与频道管理、嵌入消息与组件交互、文件上传、角色权限与服务器发现、消息处理与实时事件监听、配置示例、权限设置与最佳实践，以及 Discord 特有的限制、速率限制与错误处理策略，并给出与第三方服务的集成思路。

## 项目结构
OpenClaw 将 Discord 作为可插拔通道（plugin）接入，核心由“扩展层”注册通道、“运行时”桥接协议、以及“源码实现层”的 API 客户端、令牌解析、目录查询、组件构建与草稿流等模块组成。

```mermaid
graph TB
subgraph "扩展层"
IDX["extensions/discord/index.ts<br/>注册 Discord 插件"]
PKG["extensions/discord/package.json<br/>声明入口"]
end
subgraph "运行时与通道"
RT["运行时由插件注册"]
CH["通道：Discord由插件注册"]
end
subgraph "源码实现层"
API["src/discord/api.ts<br/>Discord API 封装与重试"]
CLI["src/discord/client.ts<br/>REST 客户端与重试策略"]
ACC["src/discord/accounts.ts<br/>账户解析与动作门控"]
TOK["src/discord/token.ts<br/>令牌解析与来源优先级"]
DIR["src/discord/directory-live.ts<br/>服务器/频道/成员目录查询"]
CMP["src/discord/components.ts<br/>组件规范与渲染"]
DFT["src/discord/draft-stream.ts<br/>预览草稿流"]
DCK["src/discord/draft-chunking.ts<br/>草稿分块参数解析"]
CHK["src/discord/chunk.ts<br/>文本分块与代码围栏平衡"]
end
IDX --> RT
IDX --> CH
CH --> API
CH --> CLI
CH --> ACC
CH --> TOK
CH --> DIR
CH --> CMP
CH --> DFT
CH --> DCK
CH --> CHK
```

图表来源
- [extensions/discord/index.ts](file://extensions/discord/index.ts#L1-L20)
- [extensions/discord/package.json](file://extensions/discord/package.json#L1-L12)
- [src/discord/api.ts](file://src/discord/api.ts#L1-L137)
- [src/discord/client.ts](file://src/discord/client.ts#L1-L61)
- [src/discord/accounts.ts](file://src/discord/accounts.ts#L1-L76)
- [src/discord/token.ts](file://src/discord/token.ts#L1-L72)
- [src/discord/directory-live.ts](file://src/discord/directory-live.ts#L1-L133)
- [src/discord/components.ts](file://src/discord/components.ts#L1-L800)
- [src/discord/draft-stream.ts](file://src/discord/draft-stream.ts#L1-L146)
- [src/discord/draft-chunking.ts](file://src/discord/draft-chunking.ts#L1-L42)
- [src/discord/chunk.ts](file://src/discord/chunk.ts#L1-L278)

章节来源
- [extensions/discord/index.ts](file://extensions/discord/index.ts#L1-L20)
- [extensions/discord/package.json](file://extensions/discord/package.json#L1-L12)

## 核心组件
- 插件注册与通道暴露：通过扩展入口注册 Discord 运行时、通道与子代理钩子，使 OpenClaw 能以统一方式路由消息与命令。
- 令牌解析与账户管理：支持多账户、环境变量回退、配置优先级，确保不同账户使用对应令牌。
- REST 客户端与重试：封装 Discord API 请求，内置重试策略与 429 处理。
- 目录查询：按当前令牌列出可访问的服务器、频道与成员，辅助配置与自动补全。
- 组件系统：支持 v2 组件容器、按钮/选择器、模态表单、媒体图集与附件引用，兼容交互式 UI 与权限控制。
- 草稿流与分块：支持“预览草稿流”与“块流”，自动平衡字符数、行数与代码围栏，保障长回复可读性。
- 文档与技能：提供官方文档与“message 工具”技能说明，指导发送、编辑、反应、线程、搜索、存在等操作。

章节来源
- [skills/discord/SKILL.md](file://skills/discord/SKILL.md#L1-L198)
- [docs/channels/discord.md](file://docs/channels/discord.md#L1-L800)

## 架构总览
下图展示从“外部请求/事件”到“内部会话路由”的关键路径，以及与 Discord API 的交互。

```mermaid
sequenceDiagram
participant U as "用户/机器人"
participant G as "OpenClaw 网关"
participant P as "Discord 插件"
participant C as "REST 客户端"
participant DAPI as "Discord API"
U->>G : "消息/命令/交互事件"
G->>P : "路由到 Discord 通道"
P->>C : "构造请求含令牌"
C->>DAPI : "HTTP 请求"
DAPI-->>C : "响应含 429/重试头"
C-->>P : "重试/降级后的结果"
P-->>G : "标准化输出消息/组件/草稿流"
G-->>U : "回复/更新/预览草稿"
```

图表来源
- [src/discord/client.ts](file://src/discord/client.ts#L1-L61)
- [src/discord/api.ts](file://src/discord/api.ts#L1-L137)

## 详细组件分析

### 认证与令牌解析
- 支持三种来源：账户配置、全局配置、默认账户的环境变量回退；自动去除“Bot ”前缀。
- 多账户解析：合并基础配置与账户级配置，决定启用状态与令牌来源。
- 动作门控：基于账户与全局 actions 开关，控制是否允许执行特定 Discord 操作。

```mermaid
flowchart TD
Start(["开始"]) --> ResolveAcc["解析账户与合并配置"]
ResolveAcc --> HasToken{"账户令牌存在？"}
HasToken --> |是| UseAcc["使用账户令牌"]
HasToken --> |否| HasGlobal{"全局令牌存在？"}
HasGlobal --> |是| UseGlobal["使用全局令牌"]
HasGlobal --> |否| EnvCheck{"默认账户且环境变量存在？"}
EnvCheck --> |是| UseEnv["使用环境变量令牌"]
EnvCheck --> |否| Fail["返回空令牌无来源"]
UseAcc --> End(["结束"])
UseGlobal --> End
UseEnv --> End
Fail --> End
```

图表来源
- [src/discord/token.ts](file://src/discord/token.ts#L1-L72)
- [src/discord/accounts.ts](file://src/discord/accounts.ts#L1-L76)

章节来源
- [src/discord/token.ts](file://src/discord/token.ts#L1-L72)
- [src/discord/accounts.ts](file://src/discord/accounts.ts#L1-L76)

### REST 客户端与重试策略
- 基于统一请求客户端封装，结合账户级重试配置与全局重试策略，对 429 自动等待与重试。
- 对 Discord API 返回体进行解析，提取“retry-after”与错误码，形成可读错误信息。

```mermaid
flowchart TD
A["调用 createDiscordClient"] --> B["解析令牌与账户配置"]
B --> C["创建 RequestClient"]
C --> D["创建重试运行器含策略"]
D --> E["发起请求"]
E --> F{"状态码 ok？"}
F --> |是| G["返回 JSON 结果"]
F --> |否| H["解析错误体/头信息"]
H --> I{"429 且有 retry-after？"}
I --> |是| J["等待后重试"]
I --> |否| K["抛出 DiscordApiError"]
J --> E
K --> L["上抛错误"]
```

图表来源
- [src/discord/client.ts](file://src/discord/client.ts#L1-L61)
- [src/discord/api.ts](file://src/discord/api.ts#L1-L137)

章节来源
- [src/discord/client.ts](file://src/discord/client.ts#L1-L61)
- [src/discord/api.ts](file://src/discord/api.ts#L1-L137)

### 目录查询（服务器/频道/成员）
- 使用当前令牌列出用户加入的服务器，再枚举各服务器的频道，支持按名称模糊匹配。
- 成员搜索支持按关键词与上限限制，同时记录用户别名以便后续识别。

```mermaid
sequenceDiagram
participant S as "调用方"
participant DL as "directory-live"
participant API as "fetchDiscord"
S->>DL : "listDiscordDirectoryGroupsLive(query, limit)"
DL->>DL : "resolveDiscordAccount + normalizeDiscordToken"
DL->>API : "GET /users/@me/guilds"
API-->>DL : "服务器列表"
loop 遍历服务器
DL->>API : "GET /guilds/{id}/channels"
API-->>DL : "频道列表"
DL->>DL : "过滤/拼装条目"
end
DL-->>S : "返回目录项"
```

图表来源
- [src/discord/directory-live.ts](file://src/discord/directory-live.ts#L1-L133)
- [src/discord/api.ts](file://src/discord/api.ts#L1-L137)

章节来源
- [src/discord/directory-live.ts](file://src/discord/directory-live.ts#L1-L133)

### 组件系统（v2 容器、按钮/选择器、模态表单）
- 规范定义：支持文本、分节、分隔符、动作行（按钮/选择器）、媒体图集、文件附件等。
- 交互控制：按钮可设置 allowedUsers 与复用开关；自定义 ID 采用命名空间编码，便于解析与路由。
- 模态表单：最多 5 个字段，支持多种输入类型与校验参数。

```mermaid
classDiagram
class 组件规范 {
+字符串/分节/分隔符/动作行
+媒体图集/文件附件
+模态表单(最多5字段)
}
class 按钮规格 {
+标签/样式/链接/禁用
+允许用户白名单
}
class 选择器规格 {
+类型/占位符/最小/最大值
+选项数组
}
class 模态字段规格 {
+类型/标签/描述/占位符
+必填/选项/长度范围/样式
}
组件规范 --> 按钮规格 : "动作行"
组件规范 --> 选择器规格 : "动作行"
组件规范 --> 模态字段规格 : "模态表单"
```

图表来源
- [src/discord/components.ts](file://src/discord/components.ts#L1-L800)

章节来源
- [src/discord/components.ts](file://src/discord/components.ts#L1-L800)

### 草稿流与分块（预览草稿流/块流）
- 预览草稿流：在目标频道持续发送或编辑临时消息，随令牌到达增量更新；受字符上限与节流控制。
- 分块参数：根据通道/账户/全局配置解析最小/最大字符数与断句偏好，避免长回复被截断。
- 文本分块：在保持 Discord 字符上限的同时，尽量维持段落与代码围栏完整性，必要时在片段间补全强调标记。

```mermaid
flowchart TD
S(["开始草稿流"]) --> Init["初始化参数最大字符/节流/最小首字数"]
Init --> Loop{"循环更新/刷新"}
Loop --> CheckStop{"已停止且非最终？"}
CheckStop --> |是| Exit["退出"]
CheckStop --> |否| Trim["裁剪空白/检查长度"]
Trim --> Over{"超过上限？"}
Over --> |是| Stop["标记停止并告警"]
Over --> |否| Same{"内容未变化？"}
Same --> |是| Next["等待下次循环"]
Same --> |否| HasMsgId{"已有消息ID？"}
HasMsgId --> |是| Edit["PATCH 编辑消息"]
HasMsgId --> |否| Send["POST 发送消息并记录ID"]
Edit --> Next
Send --> Next
Next --> Loop
Stop --> Exit
```

图表来源
- [src/discord/draft-stream.ts](file://src/discord/draft-stream.ts#L1-L146)
- [src/discord/draft-chunking.ts](file://src/discord/draft-chunking.ts#L1-L42)
- [src/discord/chunk.ts](file://src/discord/chunk.ts#L1-L278)

章节来源
- [src/discord/draft-stream.ts](file://src/discord/draft-stream.ts#L1-L146)
- [src/discord/draft-chunking.ts](file://src/discord/draft-chunking.ts#L1-L42)
- [src/discord/chunk.ts](file://src/discord/chunk.ts#L1-L278)

### 权限与访问控制
- DM 策略：支持配对、白名单、开放、禁用；未知用户默认阻断或提示配对。
- 服务器策略：默认白名单模式，支持按服务器/频道/角色/用户维度细粒度授权；提及开关与忽略其他提及可选。
- 命令与原生命令：原生命令同样遵循通道授权策略，可见但不可执行的用户会被拒绝。
- 反应通知与确认反应：可按服务器级别配置，确认反应支持多账户与全局回退。

章节来源
- [docs/channels/discord.md](file://docs/channels/discord.md#L368-L800)

### 消息处理与实时事件
- 回复标签与原生回复：支持显式回复与隐式回复链，由通道模式控制。
- 历史与上下文：支持历史窗口限制、DM 历史独立配置、主题注入为非系统提示上下文。
- 线程行为：线程作为频道会话路由，父线程元数据可用于关联父会话；线程绑定会话可持久化。

章节来源
- [docs/channels/discord.md](file://docs/channels/discord.md#L553-L781)

### 文件上传与嵌入
- 组件 v2 文件块：通过附件引用（attachment://）上传，支持 spoiler 标记。
- 传统嵌入：仍可用，但不与 v2 组件混用。
- 媒体图集：支持多文件上传与描述。

章节来源
- [skills/discord/SKILL.md](file://skills/discord/SKILL.md#L44-L86)
- [src/discord/components.ts](file://src/discord/components.ts#L1-L800)

### 服务器发现与成员搜索
- 列出当前令牌可访问的服务器与频道，支持名称模糊匹配。
- 搜索成员：按关键词与上限限制返回，同时缓存用户名/昵称/全局名等标识。

章节来源
- [src/discord/directory-live.ts](file://src/discord/directory-live.ts#L1-L133)

## 依赖关系分析
- 插件入口依赖运行时注册与通道注册，通道内部依赖 API 封装、令牌解析、账户配置、目录查询、组件系统与草稿流。
- 通道对外暴露统一的消息工具与命令能力，内部通过 REST 客户端与 Discord API 交互，遵循统一的重试与错误处理策略。

```mermaid
graph LR
EXT["extensions/discord/index.ts"] --> RT["运行时注册"]
EXT --> CH["通道注册"]
CH --> API["src/discord/api.ts"]
CH --> CLI["src/discord/client.ts"]
CH --> ACC["src/discord/accounts.ts"]
CH --> TOK["src/discord/token.ts"]
CH --> DIR["src/discord/directory-live.ts"]
CH --> CMP["src/discord/components.ts"]
CH --> DFT["src/discord/draft-stream.ts"]
CH --> DCK["src/discord/draft-chunking.ts"]
CH --> CHK["src/discord/chunk.ts"]
```

图表来源
- [extensions/discord/index.ts](file://extensions/discord/index.ts#L1-L20)
- [src/discord/api.ts](file://src/discord/api.ts#L1-L137)
- [src/discord/client.ts](file://src/discord/client.ts#L1-L61)
- [src/discord/accounts.ts](file://src/discord/accounts.ts#L1-L76)
- [src/discord/token.ts](file://src/discord/token.ts#L1-L72)
- [src/discord/directory-live.ts](file://src/discord/directory-live.ts#L1-L133)
- [src/discord/components.ts](file://src/discord/components.ts#L1-L800)
- [src/discord/draft-stream.ts](file://src/discord/draft-stream.ts#L1-L146)
- [src/discord/draft-chunking.ts](file://src/discord/draft-chunking.ts#L1-L42)
- [src/discord/chunk.ts](file://src/discord/chunk.ts#L1-L278)

章节来源
- [extensions/discord/index.ts](file://extensions/discord/index.ts#L1-L20)

## 性能考量
- 预览草稿流：通过节流与最小首字数阈值减少推送噪声；达到上限自动停止以避免反复失败。
- 文本分块：在字符与行数之间折中，尽量保留段落与代码围栏完整性，降低客户端折叠风险。
- 重试策略：对 429 自动等待并指数退避，结合抖动与最大延迟，提升整体吞吐稳定性。
- 目录查询：按需限制返回数量，避免大规模枚举带来的 API 压力。

## 故障排查指南
- 令牌缺失或格式错误：检查账户/全局配置与环境变量回退；确认未带“Bot ”前缀。
- 429 限流：查看“retry-after”头或响应体中的秒数，适当增加节流或降低并发。
- 组件交互无效：确认 allowedUsers 白名单与自定义 ID 命名空间；检查复用开关与过期时间。
- 预览草稿流异常：关注字符上限与消息 ID 获取失败；必要时强制新建消息。
- 目录查询为空：确认令牌有效且具备相应权限；检查查询关键词与大小写归一化。

章节来源
- [src/discord/token.ts](file://src/discord/token.ts#L1-L72)
- [src/discord/api.ts](file://src/discord/api.ts#L1-L137)
- [src/discord/draft-stream.ts](file://src/discord/draft-stream.ts#L1-L146)
- [src/discord/components.ts](file://src/discord/components.ts#L1-L800)
- [src/discord/directory-live.ts](file://src/discord/directory-live.ts#L1-L133)

## 结论
OpenClaw 的 Discord 渠道通过插件化架构与完善的基础设施（令牌解析、REST 客户端、目录查询、组件系统、草稿流与分块），实现了从认证、权限控制到消息与交互的全链路支持。配合官方文档与技能说明，用户可以快速完成配置、安全地进行权限治理，并利用组件与草稿流提升用户体验。针对 429 与字符上限等限制，系统提供了稳健的重试与分块策略，满足生产环境的可靠性要求。

## 附录
- 配置要点
  - 令牌来源优先级：账户配置 > 全局配置 > 默认账户环境变量。
  - DM 策略与服务器白名单：按需开启“开放/配对/白名单/禁用”。
  - 原生命令与权限：命令执行同样遵循通道授权策略。
  - 草稿流与分块：根据需要调整最小/最大字符数与断句偏好。
- 最佳实践
  - 使用账户隔离与动作门控，限制高风险操作。
  - 在私有服务器中关闭“仅提及触发”，在公开服务器中谨慎放宽。
  - 使用组件 v2 替代传统嵌入，增强交互体验。
  - 合理设置草稿流节流与首字数阈值，平衡实时性与推送噪音。
  - 对长回复启用分块并保持代码围栏完整，避免客户端折叠问题。

章节来源
- [docs/channels/discord.md](file://docs/channels/discord.md#L1-L800)
- [skills/discord/SKILL.md](file://skills/discord/SKILL.md#L1-L198)