# Twitter/X 集成

<cite>
**本文档引用的文件**
- [skills/xurl/SKILL.md](file://skills/xurl/SKILL.md)
- [README.md](file://README.md)
- [CONTRIBUTING.md](file://CONTRIBUTING.md)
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
本文件面向在 OpenClaw 生态中集成 Twitter/X（以下简称“X”）渠道的开发者与运维人员，系统化说明如何通过 xurl 工具对接 X API v2，完成认证、速率限制处理、核心功能（发帖、回复、转发、收藏、关注、私信、媒体上传）的调用，并给出 API 密钥配置、应用权限设置、账户绑定、政策合规与最佳实践建议。

X 在本仓库中的集成以“技能（Skill）”形式提供：通过 xurl 命令行工具直接访问 X API v2，支持快捷命令与原生 curl 风格的任意端点调用，自动管理认证头与输出格式，便于在自动化流程与代理会话中安全使用。

## 项目结构
与 Twitter/X 集成相关的核心位置：
- skills/xurl/SKILL.md：定义了 xurl 技能的安装、认证、常用命令、错误处理与注意事项，是本集成的权威参考。
- README.md：项目主页，包含社区与 X 官方账号链接，体现生态定位。
- CONTRIBUTING.md：贡献者指南，包含维护者与社区联系信息，便于获取支持与反馈。

```mermaid
graph TB
A["OpenClaw 项目根目录"] --> B["skills/xurl/SKILL.md<br/>xurl 技能参考"]
A --> C["README.md<br/>项目主页与社区链接"]
A --> D["CONTRIBUTING.md<br/>贡献者与维护者信息"]
B --> E["xurl CLI 工具<br/>OAuth2/应用认证"]
E --> F["X API v2 端点<br/>发帖/回复/转发/收藏/关注/私信/媒体上传"]
```

图示来源
- [skills/xurl/SKILL.md](file://skills/xurl/SKILL.md#L1-L462)
- [README.md](file://README.md#L480-L560)
- [CONTRIBUTING.md](file://CONTRIBUTING.md#L1-L175)

章节来源
- [skills/xurl/SKILL.md](file://skills/xurl/SKILL.md#L1-L462)
- [README.md](file://README.md#L480-L560)
- [CONTRIBUTING.md](file://CONTRIBUTING.md#L1-L175)

## 核心组件
- xurl 技能：封装对 X API v2 的调用，提供快捷命令与原生请求模式；自动附加认证头并统一输出 JSON。
- 认证体系：支持 OAuth2（推荐）、OAuth1、应用仅认证等多种方式；令牌持久化于用户主目录下的独立配置文件，避免在代理/LLM 会话中泄露敏感信息。
- 速率限制与错误处理：内置对 429/403 等常见错误的提示与恢复建议，指导重试与重新授权。
- 媒体上传：支持图片/视频上传与状态查询，满足带图发帖与后续媒体处理流程。
- 账户与应用管理：支持多应用隔离、多账户切换、默认用户设置与一次性覆盖参数。

章节来源
- [skills/xurl/SKILL.md](file://skills/xurl/SKILL.md#L67-L106)
- [skills/xurl/SKILL.md](file://skills/xurl/SKILL.md#L109-L151)
- [skills/xurl/SKILL.md](file://skills/xurl/SKILL.md#L279-L296)
- [skills/xurl/SKILL.md](file://skills/xurl/SKILL.md#L444-L461)

## 架构总览
下图展示了从 OpenClaw 使用者到 xurl CLI 再到 X API v2 的整体调用链路，以及认证与速率限制的关键节点。

```mermaid
sequenceDiagram
participant User as "使用者"
participant Skill as "xurl 技能"
participant CLI as "xurl CLI"
participant Auth as "认证存储"
participant XAPI as "X API v2"
User->>Skill : 触发技能如发帖/回复/上传
Skill->>CLI : 解析参数并构造请求
CLI->>Auth : 读取默认应用/账户配置
Auth-->>CLI : 返回令牌/凭据
CLI->>XAPI : 发送带认证头的请求
XAPI-->>CLI : 返回 JSON 响应
CLI-->>Skill : 输出结构化结果
Skill-->>User : 呈现结果或触发下一步动作
```

图示来源
- [skills/xurl/SKILL.md](file://skills/xurl/SKILL.md#L105-L106)
- [skills/xurl/SKILL.md](file://skills/xurl/SKILL.md#L314-L336)
- [skills/xurl/SKILL.md](file://skills/xurl/SKILL.md#L444-L461)

## 详细组件分析

### 认证与密钥配置
- 安装与前置条件
  - 需要安装 xurl CLI 并完成认证检查；首次使用前必须先进行认证。
  - 强调“秘密安全”：禁止在代理/LLM 会话中打印、解析或传递凭据；禁止使用 verbose 模式；敏感标志不可在会话中使用。
- 应用注册与认证
  - 推荐使用 OAuth2；应用凭据需在用户本地手动注册，之后通过命令完成认证。
  - 支持多应用与多账户：可设置默认应用与默认用户，或在单次请求中覆盖。
- 令牌存储
  - 令牌保存在用户主目录的独立 YAML 文件中，每个应用隔离存储，避免泄露风险。

```mermaid
flowchart TD
Start(["开始"]) --> Install["安装 xurl CLI"]
Install --> Register["在本地注册应用凭据"]
Register --> Auth["执行 OAuth2 认证"]
Auth --> Store["令牌写入独立配置文件"]
Store --> Use["后续命令自动附加认证头"]
Use --> End(["结束"])
```

图示来源
- [skills/xurl/SKILL.md](file://skills/xurl/SKILL.md#L37-L64)
- [skills/xurl/SKILL.md](file://skills/xurl/SKILL.md#L67-L106)
- [skills/xurl/SKILL.md](file://skills/xurl/SKILL.md#L426-L441)

章节来源
- [skills/xurl/SKILL.md](file://skills/xurl/SKILL.md#L37-L106)
- [skills/xurl/SKILL.md](file://skills/xurl/SKILL.md#L426-L441)

### 速率限制与错误处理
- 速率限制
  - X API 对各端点施加速率限制；写操作（发帖、回复、点赞、转发）比读操作更严格。
  - 出现 429 时建议等待后重试。
- 权限范围
  - OAuth2 默认申请广泛范围；若出现 403，可能缺少特定作用域，需重新授权获取新令牌。
- 错误处理
  - 所有错误以 JSON 形式返回，便于解析；认证失败时建议重新认证或检查令牌有效性。

```mermaid
flowchart TD
Req["发起请求"] --> Resp{"响应状态"}
Resp --> |2xx| Done["成功返回 JSON"]
Resp --> |401/403| Reauth["重新认证/检查作用域"]
Resp --> |429| Retry["等待后重试"]
Reauth --> Retry
Retry --> Req
Done --> End["结束"]
```

图示来源
- [skills/xurl/SKILL.md](file://skills/xurl/SKILL.md#L455-L457)
- [skills/xurl/SKILL.md](file://skills/xurl/SKILL.md#L444-L450)

章节来源
- [skills/xurl/SKILL.md](file://skills/xurl/SKILL.md#L444-L461)

### 核心功能实现要点
- 发布与回复
  - 发布文本、带媒体的发布、回复与引用回帖均受速率限制约束；回复时可附带媒体 ID。
- 收藏、转发与互动
  - 提供收藏/取消收藏、转发/取消转发、点赞/取消点赞等快捷命令。
- 关注与社交图谱
  - 支持关注/取消关注、屏蔽/解除屏蔽、静音/解除静音；可列出关注/粉丝列表。
- 私信
  - 支持发送私信与列出最近对话事件。
- 媒体上传
  - 自动识别图片/视频类型；可指定媒体类型与分类；支持轮询上传状态直至完成；上传完成后用于发帖。

```mermaid
sequenceDiagram
participant User as "使用者"
participant Skill as "xurl 技能"
participant CLI as "xurl CLI"
participant Media as "媒体上传"
participant Post as "发帖接口"
User->>Skill : 上传媒体
Skill->>CLI : 执行上传命令
CLI->>Media : 上传文件并返回媒体 ID
Media-->>CLI : 返回媒体 ID
CLI-->>Skill : 输出 JSON
User->>Skill : 发布带媒体的帖子
Skill->>CLI : 执行发帖命令携带媒体 ID
CLI->>Post : 创建带媒体的推文
Post-->>CLI : 返回结果
CLI-->>Skill : 输出 JSON
```

图示来源
- [skills/xurl/SKILL.md](file://skills/xurl/SKILL.md#L161-L186)
- [skills/xurl/SKILL.md](file://skills/xurl/SKILL.md#L279-L296)
- [skills/xurl/SKILL.md](file://skills/xurl/SKILL.md#L384-L403)

章节来源
- [skills/xurl/SKILL.md](file://skills/xurl/SKILL.md#L161-L186)
- [skills/xurl/SKILL.md](file://skills/xurl/SKILL.md#L244-L266)
- [skills/xurl/SKILL.md](file://skills/xurl/SKILL.md#L279-L296)
- [skills/xurl/SKILL.md](file://skills/xurl/SKILL.md#L384-L403)

### 原生 API 访问与流式接口
- 原生访问
  - 可直接使用 xurl 访问任意 X API v2 端点，支持指定方法、JSON 请求体、自定义头部与流式模式。
- 流式接口
  - 已知流式端点包括搜索流、随机采样流等；可通过参数强制启用流式模式。

```mermaid
flowchart TD
A["输入端点/参数"] --> B{"是否为已知流式端点？"}
B --> |是| S["启用流式模式"]
B --> |否| R["常规请求"]
S --> C["持续接收数据流"]
R --> D["一次性返回 JSON"]
C --> E["输出 JSON"]
D --> E
```

图示来源
- [skills/xurl/SKILL.md](file://skills/xurl/SKILL.md#L314-L352)

章节来源
- [skills/xurl/SKILL.md](file://skills/xurl/SKILL.md#L314-L352)

### 多应用与多账户管理
- 多应用隔离：每个应用拥有独立凭据与令牌，避免相互影响。
- 多账户切换：可在同一应用下切换不同账户，或设置默认账户。
- 一次性覆盖：单次请求可通过参数覆盖默认应用与账户。

章节来源
- [skills/xurl/SKILL.md](file://skills/xurl/SKILL.md#L426-L441)
- [skills/xurl/SKILL.md](file://skills/xurl/SKILL.md#L300-L311)
- [skills/xurl/SKILL.md](file://skills/xurl/SKILL.md#L458-L461)

## 依赖关系分析
- 组件耦合
  - xurl 技能依赖于 xurl CLI 工具；CLI 依赖于用户的本地认证配置与 X API v2。
- 外部依赖
  - X API v2：所有调用最终落到 X 的 REST/Streaming 端点。
- 潜在风险
  - 若未正确配置认证或令牌过期，将导致 401/403；若超出速率限制将收到 429。
- 合规与安全
  - 严禁在代理/LLM 会话中暴露凭据；避免使用 verbose 模式；敏感标志禁用。

```mermaid
graph TB
Skill["xurl 技能"] --> CLI["xurl CLI"]
CLI --> Auth["本地认证存储"]
CLI --> XAPI["X API v2"]
Auth -.-> Secrets["凭据/令牌"]
```

图示来源
- [skills/xurl/SKILL.md](file://skills/xurl/SKILL.md#L105-L106)
- [skills/xurl/SKILL.md](file://skills/xurl/SKILL.md#L444-L461)

章节来源
- [skills/xurl/SKILL.md](file://skills/xurl/SKILL.md#L105-L106)
- [skills/xurl/SKILL.md](file://skills/xurl/SKILL.md#L444-L461)

## 性能考虑
- 速率限制策略
  - 写操作更严格，建议在批量任务中增加退避与重试逻辑；遇到 429 时按指数退避等待。
- 媒体上传
  - 视频上传需轮询状态，建议在上传完成后立即使用媒体 ID 发布，减少中间等待时间。
- 输出与解析
  - 所有响应为 JSON，便于流水线处理；避免在代理会话中开启 verbose 以减少输出体积与泄露风险。

## 故障排除指南
- 认证问题
  - 使用认证状态检查命令确认凭据是否有效；若失败，重新执行 OAuth2 认证。
- 权限不足
  - 出现 403 时，重新授权以获取所需作用域的令牌。
- 速率限制
  - 出现 429 时等待后重试；必要时降低写操作频率。
- 多应用/多账户
  - 如需切换应用或账户，使用默认设置或一次性覆盖参数；确认默认用户是否存在。

章节来源
- [skills/xurl/SKILL.md](file://skills/xurl/SKILL.md#L444-L461)
- [skills/xurl/SKILL.md](file://skills/xurl/SKILL.md#L455-L461)
- [skills/xurl/SKILL.md](file://skills/xurl/SKILL.md#L426-L441)

## 结论
通过 xurl 技能与 X API v2 的结合，OpenClaw 能够在保证安全与合规的前提下，稳定地完成发帖、回复、转发、收藏、关注、私信与媒体上传等核心功能。遵循速率限制与权限范围的最佳实践，配合多应用/多账户管理，可进一步提升自动化流程的可靠性与扩展性。

## 附录

### 快速参考：常用命令与工作流
- 发布与回复
  - 发布文本、带媒体的发布、回复与引用回帖。
- 收藏/转发/点赞
  - 收藏/取消收藏、转发/取消转发、点赞/取消点赞。
- 关注/社交图谱
  - 关注/取消关注、屏蔽/解除屏蔽、静音/解除静音；列出关注/粉丝。
- 私信
  - 发送私信与列出最近对话。
- 媒体上传
  - 自动识别类型、指定类型与分类、轮询状态、上传后发帖。

章节来源
- [skills/xurl/SKILL.md](file://skills/xurl/SKILL.md#L109-L151)
- [skills/xurl/SKILL.md](file://skills/xurl/SKILL.md#L161-L186)
- [skills/xurl/SKILL.md](file://skills/xurl/SKILL.md#L244-L266)
- [skills/xurl/SKILL.md](file://skills/xurl/SKILL.md#L279-L296)
- [skills/xurl/SKILL.md](file://skills/xurl/SKILL.md#L384-L403)

### 政策合规与最佳实践
- 机密安全
  - 严禁在代理/LLM 会话中打印、解析或传递凭据；禁止使用 verbose 模式；禁用敏感标志。
- 速率限制
  - 写操作更严格，注意退避与重试；遇到 429 等错误按提示等待后重试。
- 权限范围
  - OAuth2 默认广泛范围；若出现 403，重新授权以获取所需作用域。
- 多应用/多账户
  - 使用默认设置或一次性覆盖参数；确认默认用户存在。

章节来源
- [skills/xurl/SKILL.md](file://skills/xurl/SKILL.md#L73-L82)
- [skills/xurl/SKILL.md](file://skills/xurl/SKILL.md#L455-L461)
- [skills/xurl/SKILL.md](file://skills/xurl/SKILL.md#L426-L441)