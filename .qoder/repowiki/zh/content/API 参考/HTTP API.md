# HTTP API

<cite>
**本文引用的文件**
- [openai-http.ts](file://src/gateway/openai-http.ts)
- [openresponses-http.ts](file://src/gateway/openresponses-http.ts)
- [open-responses.schema.ts](file://src/gateway/open-responses.schema.ts)
- [http-common.ts](file://src/gateway/http-common.ts)
- [auth.ts](file://src/gateway/auth.ts)
- [auth-rate-limit.ts](file://src/gateway/auth-rate-limit.ts)
- [csrf.ts](file://src/browser/csrf.ts)
- [openai-http-api.md](file://docs/gateway/openai-http-api.md)
- [openresponses-http-api.md](file://docs/gateway/openresponses-http-api.md)
- [openresponses-gateway.md](file://docs/zh-CN/experiments/plans/openresponses-gateway.md)
- [openresponses-http.test.ts](file://src/gateway/openresponses-http.test.ts)
- [http-common.test.ts](file://src/gateway/http-common.test.ts)
- [configure.gateway.ts](file://src/commands/configure.gateway.ts)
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
本文件系统性梳理 OpenClaw Gateway 的 HTTP API，覆盖以下内容：
- OpenAI 兼容 Chat Completions 端点（/v1/chat/completions）
- OpenResponses 兼容 Responses 端点（/v1/responses）
- 自定义 HTTP 端点的路由、参数校验、响应格式与错误码
- 认证方法、速率限制、CORS 与安全头策略
- 调用示例、配置说明与监控指标

## 项目结构
- HTTP 层由通用工具与具体处理器组成：
  - 通用工具：安全头、JSON/SSE 工具、错误码封装
  - 认证与速率限制：统一授权流程与滑动窗口限流
  - OpenAI 兼容处理器：/v1/chat/completions
  - OpenResponses 处理器：/v1/responses
- 文档与测试：官方文档与端到端测试保障接口行为一致性

```mermaid
graph TB
subgraph "HTTP 层"
HC["http-common.ts<br/>安全头/JSON/SSE/错误码"]
AUTH["auth.ts<br/>认证/速率限制"]
RL["auth-rate-limit.ts<br/>滑动窗口限流"]
CSRF["csrf.ts<br/>浏览器跨站防护"]
end
subgraph "端点处理器"
OA["openai-http.ts<br/>/v1/chat/completions"]
OR["openresponses-http.ts<br/>/v1/responses"]
ORS["open-responses.schema.ts<br/>Zod 校验"]
end
HC --> OA
HC --> OR
AUTH --> OA
AUTH --> OR
RL --> AUTH
CSRF --> OA
CSRF --> OR
ORS --> OR
```

图表来源
- [http-common.ts](file://src/gateway/http-common.ts#L1-L109)
- [auth.ts](file://src/gateway/auth.ts#L1-L504)
- [auth-rate-limit.ts](file://src/gateway/auth-rate-limit.ts#L1-L233)
- [csrf.ts](file://src/browser/csrf.ts#L1-L87)
- [openai-http.ts](file://src/gateway/openai-http.ts#L1-L613)
- [openresponses-http.ts](file://src/gateway/openresponses-http.ts#L1-L847)
- [open-responses.schema.ts](file://src/gateway/open-responses.schema.ts#L1-L362)

章节来源
- [openai-http.ts](file://src/gateway/openai-http.ts#L1-L613)
- [openresponses-http.ts](file://src/gateway/openresponses-http.ts#L1-L847)
- [open-responses.schema.ts](file://src/gateway/open-responses.schema.ts#L1-L362)
- [http-common.ts](file://src/gateway/http-common.ts#L1-L109)
- [auth.ts](file://src/gateway/auth.ts#L1-L504)
- [auth-rate-limit.ts](file://src/gateway/auth-rate-limit.ts#L1-L233)
- [csrf.ts](file://src/browser/csrf.ts#L1-L87)

## 核心组件
- 安全头与通用响应
  - 默认安全头：X-Content-Type-Options、Referrer-Policy、Permissions-Policy、可选 HSTS
  - JSON/SSE 工具：统一 Content-Type、SSE 头、[DONE] 结束标记
  - 错误码：400/401/405/413/429/500
- 认证与速率限制
  - 支持 none/token/password/trusted-proxy 四种模式
  - 滑动窗口限流，支持按作用域区分凭据类型
- OpenAI 兼容端点
  - 路径：/v1/chat/completions
  - 支持非流式与 SSE 流式响应
  - 图像 URL/数据合并到消息，支持多图与大小限制
- OpenResponses 端点
  - 路径：/v1/responses
  - 基于 item 的输入，支持 message/function_call/function_call_output/reasoning/item_reference
  - SSE 事件流：response.*、output_item.*、content_part.*、output_text.*

章节来源
- [http-common.ts](file://src/gateway/http-common.ts#L1-L109)
- [auth.ts](file://src/gateway/auth.ts#L1-L504)
- [auth-rate-limit.ts](file://src/gateway/auth-rate-limit.ts#L1-L233)
- [openai-http.ts](file://src/gateway/openai-http.ts#L1-L613)
- [openresponses-http.ts](file://src/gateway/openresponses-http.ts#L1-L847)
- [open-responses.schema.ts](file://src/gateway/open-responses.schema.ts#L1-L362)

## 架构总览
HTTP 请求在进入端点前先经过通用中间件与认证检查，随后根据路径分发到对应处理器。处理器负责：
- 参数校验（Zod/OpenAI 规范）
- 会话上下文解析（用户/代理/消息通道）
- 调用 Agent 执行并返回 JSON 或 SSE

```mermaid
sequenceDiagram
participant C as "客户端"
participant G as "网关(HTTP)"
participant A as "认证/限流(auth.ts)"
participant P as "端点处理器(openai/openresponses)"
participant E as "Agent执行"
C->>G : "POST /v1/... (Authorization : Bearer)"
G->>A : "authorizeGatewayConnect()"
A-->>G : "授权结果(ok/限流/失败)"
alt 授权失败
G-->>C : "401/429 JSON 错误"
else 授权成功
G->>P : "handleGatewayPostJsonEndpoint() + 解析请求体"
P-->>G : "参数校验/构建上下文"
G->>E : "agentCommandFromIngress()"
E-->>G : "结果(payloads/meta)"
alt 非流式
G-->>C : "200 JSON 响应"
else 流式
G-->>C : "SSE 事件流"
end
end
```

图表来源
- [auth.ts](file://src/gateway/auth.ts#L378-L494)
- [openai-http.ts](file://src/gateway/openai-http.ts#L408-L612)
- [openresponses-http.ts](file://src/gateway/openresponses-http.ts#L265-L800)
- [http-common.ts](file://src/gateway/http-common.ts#L24-L108)

## 详细组件分析

### OpenAI 兼容端点：/v1/chat/completions
- HTTP 方法与路由
  - 方法：POST
  - 路径：/v1/chat/completions
  - 端口：与 WebSocket 端口同端口复用
- 认证
  - Bearer Token 或 Password（取决于配置）
  - 支持速率限制，失败次数过多返回 429 并带 Retry-After
- 请求体字段
  - model、messages（含 role/content）、stream、user
  - 支持 image_url（data URI/base64 与 URL），限制数量与总大小
- 响应
  - 非流式：标准 OpenAI Chat Completion JSON
  - 流式：SSE，事件为 chat.completion.chunk
- 会话行为
  - 默认每请求无状态；若提供 user 则派生稳定会话键
- 错误码
  - 400：无效请求体/图像内容非法/缺少用户消息
  - 401：未授权
  - 405：方法不允许
  - 500：内部错误

```mermaid
flowchart TD
Start(["进入 /v1/chat/completions"]) --> Auth["认证与速率限制"]
Auth --> |失败| Err401["返回 401/429"]
Auth --> |成功| Parse["解析 messages 与图像"]
Parse --> Valid{"校验通过？"}
Valid --> |否| Err400["返回 400 invalid_request_error"]
Valid --> |是| Run["构建命令并执行 Agent"]
Run --> Stream{"stream=true？"}
Stream --> |否| Resp200["返回 JSON 响应"]
Stream --> |是| SSE["SSE 事件流"]
SSE --> Done(["结束 [DONE]"])
Resp200 --> End(["完成"])
```

图表来源
- [openai-http.ts](file://src/gateway/openai-http.ts#L408-L612)
- [http-common.ts](file://src/gateway/http-common.ts#L24-L108)
- [auth.ts](file://src/gateway/auth.ts#L378-L494)

章节来源
- [openai-http.ts](file://src/gateway/openai-http.ts#L1-L613)
- [openai-http-api.md](file://docs/gateway/openai-http-api.md#L1-L133)

### OpenResponses 端点：/v1/responses
- HTTP 方法与路由
  - 方法：POST
  - 路径：/v1/responses
  - 端口：与 WebSocket 端口同端口复用
- 认证
  - Bearer Token 或 Password（取决于配置）
  - 支持速率限制，失败次数过多返回 429 并带 Retry-After
- 请求体字段（当前支持）
  - model、input（字符串或 ItemParam 数组）、instructions、tools、tool_choice、stream、max_output_tokens、user
  - 当前忽略字段：max_tool_calls、reasoning、metadata、store、previous_response_id、truncation
- Item 输入
  - message（role: system/developer/user/assistant；content: 字符串或内容部件）
  - function_call_output（工具调用结果回传）
  - reasoning、item_reference（兼容但忽略）
- 工具（客户端函数工具）
  - tools: function 类型定义；tool_choice 支持 none/required/auto(function)
- 图像与文件
  - input_image：支持 base64/url；input_file：支持 base64/url
  - URL 来源受 allowUrl 与 urlAllowlist 控制；有最大 URL 数限制
- 响应
  - 非流式：ResponseResource（object=response，status=completed/incomplete/failed）
  - 流式：SSE 事件流，包含 response.created/in_progress/completed/failed、output_item.added/done、content_part.added/done、output_text.delta/done
- 会话行为
  - 默认每请求无状态；若提供 user 则派生稳定会话键
- 错误码
  - 400：无效请求体/工具配置非法/图像/文件解析失败/缺少用户消息
  - 401：未授权
  - 405：方法不允许
  - 500：内部错误

```mermaid
sequenceDiagram
participant C as "客户端"
participant H as "处理器(openresponses-http.ts)"
participant Z as "Zod 校验(open-responses.schema.ts)"
participant A as "Agent 执行"
C->>H : "POST /v1/responses (Authorization : Bearer)"
H->>Z : "CreateResponseBodySchema.safeParse()"
alt 校验失败
H-->>C : "400 invalid_request_error"
else 校验通过
H->>A : "runResponsesAgentCommand()"
alt 非流式
A-->>H : "结果(payloads/meta)"
H-->>C : "200 ResponseResource"
else 流式
H-->>C : "SSE 事件流"
H-->>C : "response.created/in_progress"
H-->>C : "output_item.added/content_part.added"
H-->>C : "output_text.delta*"
H-->>C : "output_text.done/content_part.done/output_item.done/response.completed"
H-->>C : "data : [DONE]"
end
end
```

图表来源
- [openresponses-http.ts](file://src/gateway/openresponses-http.ts#L265-L800)
- [open-responses.schema.ts](file://src/gateway/open-responses.schema.ts#L181-L206)
- [http-common.ts](file://src/gateway/http-common.ts#L102-L108)

章节来源
- [openresponses-http.ts](file://src/gateway/openresponses-http.ts#L1-L847)
- [open-responses.schema.ts](file://src/gateway/open-responses.schema.ts#L1-L362)
- [openresponses-http-api.md](file://docs/gateway/openresponses-http-api.md#L1-L355)
- [openresponses-gateway.md](file://docs/zh-CN/experiments/plans/openresponses-gateway.md#L1-L127)
- [openresponses-http.test.ts](file://src/gateway/openresponses-http.test.ts#L143-L183)

### 通用 HTTP 工具与安全头
- 安全头
  - 默认设置：X-Content-Type-Options、Referrer-Policy、Permissions-Policy
  - 可选 HSTS（strictTransportSecurity）
- JSON/SSE 工具
  - 统一 JSON 响应、文本响应、方法不允许、未授权、速率限制
  - SSE 头与 [DONE] 结束标记
- CSRF 保护（浏览器侧）
  - 对跨站变更类请求（POST/PUT/PATCH/DELETE）进行拒绝，OPTIONS 预检除外

章节来源
- [http-common.ts](file://src/gateway/http-common.ts#L1-L109)
- [http-common.test.ts](file://src/gateway/http-common.test.ts#L1-L49)
- [csrf.ts](file://src/browser/csrf.ts#L1-L87)

### 认证与速率限制
- 认证模式
  - none/token/password/trusted-proxy
  - 支持 Tailscale 身份透传（HTTP 场景禁用，WS 控制台启用）
- 速率限制
  - 滑动窗口：失败次数超过阈值后锁定一段时间
  - 支持按作用域区分凭据类型（共享密钥/设备令牌/钩子等）
  - 本地回环地址默认豁免

章节来源
- [auth.ts](file://src/gateway/auth.ts#L1-L504)
- [auth-rate-limit.ts](file://src/gateway/auth-rate-limit.ts#L1-L233)

## 依赖关系分析
- 端点处理器依赖
  - http-common.ts：统一响应与安全头
  - auth.ts：认证与速率限制
  - open-responses.schema.ts：OpenResponses 请求体与事件类型校验
- 关键耦合点
  - 认证与速率限制贯穿所有端点
  - OpenAI 端点与 OpenResponses 端点共享通用 JSON/SSE 工具
  - CSRF 保护仅对浏览器发起的变更类请求生效

```mermaid
graph LR
HC["http-common.ts"] --> OA["openai-http.ts"]
HC --> OR["openresponses-http.ts"]
AUTH["auth.ts"] --> OA
AUTH --> OR
RL["auth-rate-limit.ts"] --> AUTH
ORS["open-responses.schema.ts"] --> OR
CSRF["csrf.ts"] --> OA
CSRF --> OR
```

图表来源
- [openai-http.ts](file://src/gateway/openai-http.ts#L1-L613)
- [openresponses-http.ts](file://src/gateway/openresponses-http.ts#L1-L847)
- [open-responses.schema.ts](file://src/gateway/open-responses.schema.ts#L1-L362)
- [http-common.ts](file://src/gateway/http-common.ts#L1-L109)
- [auth.ts](file://src/gateway/auth.ts#L1-L504)
- [auth-rate-limit.ts](file://src/gateway/auth-rate-limit.ts#L1-L233)
- [csrf.ts](file://src/browser/csrf.ts#L1-L87)

章节来源
- [openai-http.ts](file://src/gateway/openai-http.ts#L1-L613)
- [openresponses-http.ts](file://src/gateway/openresponses-http.ts#L1-L847)
- [open-responses.schema.ts](file://src/gateway/open-responses.schema.ts#L1-L362)
- [http-common.ts](file://src/gateway/http-common.ts#L1-L109)
- [auth.ts](file://src/gateway/auth.ts#L1-L504)
- [auth-rate-limit.ts](file://src/gateway/auth-rate-limit.ts#L1-L233)
- [csrf.ts](file://src/browser/csrf.ts#L1-L87)

## 性能考量
- 流式传输
  - SSE 逐段推送，降低首字节延迟
  - 事件类型明确，便于前端缓冲与渲染
- 限流与安全
  - 认证失败计数与锁定期避免暴力破解
  - 默认豁免本地回环地址，提升开发体验
- 资源限制
  - OpenAI 端点：图像数量与总大小限制
  - OpenResponses 端点：URL 源上限、文件/图像大小限制、PDF 解析参数
- 建议
  - 生产环境开启 HSTS 与网络出站白名单
  - 合理配置速率限制参数与日志告警

## 故障排查指南
- 常见错误与定位
  - 401 未授权：确认 Authorization 头与配置的认证模式一致
  - 429 速率限制：查看 Retry-After，检查失败尝试是否过多
  - 400 无效请求：核对请求体字段与类型（OpenAI messages 或 OpenResponses input/items）
  - 405 方法不允许：确认使用 POST
  - 500 内部错误：查看服务端日志与 Agent 执行状态
- 端到端验证
  - OpenResponses 端点默认禁用，需在配置中启用
  - e2e 测试覆盖禁用态返回 404、请求体校验错误返回 400

章节来源
- [openresponses-http.test.ts](file://src/gateway/openresponses-http.test.ts#L143-L183)
- [http-common.ts](file://src/gateway/http-common.ts#L47-L71)
- [auth.ts](file://src/gateway/auth.ts#L378-L494)
- [auth-rate-limit.ts](file://src/gateway/auth-rate-limit.ts#L141-L172)

## 结论
- OpenClaw Gateway 提供两条稳定且可扩展的 HTTP API：
  - OpenAI 兼容端点适合现有生态迁移
  - OpenResponses 端点面向智能体工作流与语义事件流
- 通过统一的安全头、认证与限流机制，确保生产可用性与安全性
- 建议在私有网络或受控入口部署，结合 HSTS 与出站白名单强化安全

## 附录

### 认证配置要点
- 支持四种模式：none/token/password/trusted-proxy
- trusted-proxy 需要配置受信代理列表与必要头
- 可通过环境变量或配置项注入密钥

章节来源
- [configure.gateway.ts](file://src/commands/configure.gateway.ts#L281-L326)
- [auth.ts](file://src/gateway/auth.ts#L217-L292)

### CORS 与安全头
- 默认安全头：X-Content-Type-Options、Referrer-Policy、Permissions-Policy
- 可选 HSTS（strictTransportSecurity）
- 浏览器变更类请求的 CSRF 保护（跨站拒绝）

章节来源
- [http-common.ts](file://src/gateway/http-common.ts#L11-L22)
- [http-common.test.ts](file://src/gateway/http-common.test.ts#L1-L49)
- [csrf.ts](file://src/browser/csrf.ts#L1-L87)

### 监控指标
- 插件 diagnostics-otel 提供 OpenTelemetry 指标导出能力（可选）
- 支持 traces/metrics/logs 导出端点与采样率配置

章节来源
- [service.ts](file://extensions/diagnostics-otel/src/service.ts#L72-L148)