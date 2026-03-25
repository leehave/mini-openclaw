# 插件 SDK API

<cite>
**本文引用的文件**
- [src/plugin-sdk/index.ts](file://src/plugin-sdk/index.ts)
- [src/plugin-sdk/runtime.ts](file://src/plugin-sdk/runtime.ts)
- [src/plugins/types.ts](file://src/plugins/types.ts)
- [src/plugins/runtime/types.ts](file://src/plugins/runtime/types.ts)
- [src/plugins/config-schema.ts](file://src/plugins/config-schema.ts)
- [src/plugins/http-registry.ts](file://src/plugins/http-registry.ts)
- [src/plugins/http-path.ts](file://src/plugins/http-path.ts)
- [src/plugins/hooks.ts](file://src/plugins/hooks.ts)
- [src/plugins/tools.ts](file://src/plugins/tools.ts)
- [src/plugins/registry.ts](file://src/plugins/registry.ts)
- [docs/plugins/manifest.md](file://docs/plugins/manifest.md)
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
本文件为 OpenClaw 插件 SDK 的权威 API 文档，面向插件开发者与维护者，系统性阐述插件生命周期、事件钩子、工具注册机制、配置文件格式、依赖与版本管理、打包与分发、更新流程、调试与测试、以及性能优化建议。文档以仓库中的实际实现为依据，辅以可视化图示帮助理解。

## 项目结构
OpenClaw 插件体系由“SDK 入口导出”“运行时环境”“类型与钩子系统”“工具与注册表”“HTTP 路由与命令”等模块构成，形成“声明式注册 + 运行时执行”的闭环。

```mermaid
graph TB
subgraph "插件 SDK 核心"
IDX["src/plugin-sdk/index.ts<br/>入口导出聚合"]
RUNTIME_SDK["src/plugin-sdk/runtime.ts<br/>运行时封装"]
TYPES["src/plugins/types.ts<br/>插件 API 类型定义"]
RT_TYPES["src/plugins/runtime/types.ts<br/>运行时类型"]
CFG_SCHEMA["src/plugins/config-schema.ts<br/>空配置模式"]
HTTP_REG["src/plugins/http-registry.ts<br/>HTTP 路由注册"]
HTTP_PATH["src/plugins/http-path.ts<br/>路径规范化"]
end
subgraph "运行与调度"
HOOKS["src/plugins/hooks.ts<br/>钩子运行器"]
TOOLS["src/plugins/tools.ts<br/>工具解析与去重"]
REGISTRY["src/plugins/registry.ts<br/>注册表与 API 构造"]
end
subgraph "文档与规范"
MANIFEST["docs/plugins/manifest.md<br/>插件清单与校验"]
end
IDX --> TYPES
IDX --> RUNTIME_SDK
IDX --> HOOKS
IDX --> TOOLS
IDX --> REGISTRY
IDX --> HTTP_REG
IDX --> HTTP_PATH
IDX --> CFG_SCHEMA
IDX --> MANIFEST
```

图表来源
- [src/plugin-sdk/index.ts](file://src/plugin-sdk/index.ts#L1-L806)
- [src/plugins/hooks.ts](file://src/plugins/hooks.ts#L1-L763)
- [src/plugins/tools.ts](file://src/plugins/tools.ts#L1-L140)
- [src/plugins/registry.ts](file://src/plugins/registry.ts#L1-L625)
- [src/plugins/http-registry.ts](file://src/plugins/http-registry.ts#L1-L93)
- [src/plugins/http-path.ts](file://src/plugins/http-path.ts#L1-L15)
- [src/plugins/config-schema.ts](file://src/plugins/config-schema.ts#L1-L34)
- [docs/plugins/manifest.md](file://docs/plugins/manifest.md#L1-L76)

章节来源
- [src/plugin-sdk/index.ts](file://src/plugin-sdk/index.ts#L1-L806)
- [docs/plugins/manifest.md](file://docs/plugins/manifest.md#L1-L76)

## 核心组件
- 插件 API 与类型：定义插件能力边界（工具、钩子、HTTP 路由、CLI、服务、命令、上下文引擎、通道注册等），并提供统一的 OpenClawPluginApi。
- 钩子系统：提供按阶段的生命周期钩子，支持顺序合并或并行触发，并内置错误捕获策略。
- 工具注册与解析：从已加载插件中解析工具工厂，进行名称冲突检测、可选工具白名单过滤与元数据标注。
- 注册表与 API 构造：集中管理插件的工具、钩子、通道、提供方、网关方法、HTTP 路由、CLI、服务、命令等，生成插件专属 API。
- HTTP 路由注册：对路径进行规范化与冲突检测，支持精确匹配与前缀匹配，区分网关认证与插件自认证。
- 运行时封装：将外部日志器适配为 SDK 内部运行时环境，提供退出语义。
- 配置模式：提供空配置模式（无字段）作为最小可用模式，便于零配置插件快速起步。

章节来源
- [src/plugins/types.ts](file://src/plugins/types.ts#L248-L306)
- [src/plugins/hooks.ts](file://src/plugins/hooks.ts#L126-L760)
- [src/plugins/tools.ts](file://src/plugins/tools.ts#L45-L139)
- [src/plugins/registry.ts](file://src/plugins/registry.ts#L185-L624)
- [src/plugins/http-registry.ts](file://src/plugins/http-registry.ts#L12-L92)
- [src/plugin-sdk/runtime.ts](file://src/plugin-sdk/runtime.ts#L9-L44)
- [src/plugins/config-schema.ts](file://src/plugins/config-schema.ts#L13-L33)

## 架构总览
下图展示插件在运行期的关键交互：插件通过 OpenClawPluginApi 注册能力；运行时根据注册内容组织工具、钩子、HTTP 路由、命令与服务；钩子运行器负责在不同阶段调用插件处理器。

```mermaid
sequenceDiagram
participant Dev as "插件开发者"
participant API as "OpenClawPluginApi"
participant REG as "插件注册表"
participant RUN as "运行时"
participant HK as "钩子运行器"
participant HTT as "HTTP 路由"
Dev->>API : 调用 registerTool/registerHook/registerHttpRoute...
API->>REG : 记录工具/钩子/路由等注册项
RUN->>REG : 加载插件并构造 API
RUN->>HK : 在生命周期阶段触发钩子
HK-->>RUN : 合并结果/并行执行
RUN->>HTT : 分发 HTTP 请求到对应处理器
HTT-->>RUN : 返回处理结果
```

图表来源
- [src/plugins/registry.ts](file://src/plugins/registry.ts#L575-L608)
- [src/plugins/hooks.ts](file://src/plugins/hooks.ts#L203-L264)
- [src/plugins/http-registry.ts](file://src/plugins/http-registry.ts#L12-L92)

## 详细组件分析

### 组件 A：插件 API 与生命周期钩子
- OpenClawPluginApi 提供统一入口，支持：
  - 工具注册（单个或工厂）、钩子注册（事件名数组）、HTTP 路由注册、通道注册、网关方法注册、CLI 注册、服务注册、命令注册、上下文引擎注册、路径解析、生命周期钩子 on。
- 生命周期钩子覆盖代理运行、消息收发、工具调用、会话与子代理、网关启停等关键节点，部分钩子支持顺序合并（如消息发送、工具调用、子代理路由），部分并发触发（如消息接收、LLM 输入/输出、会话开始/结束等）。
- 钩子运行器具备错误捕获与日志能力，支持按优先级排序与结果合并策略。

```mermaid
classDiagram
class OpenClawPluginApi {
+id : string
+name : string
+version? : string
+description? : string
+source : string
+config : OpenClawConfig
+pluginConfig? : Record<string, unknown>
+runtime : PluginRuntime
+logger : PluginLogger
+registerTool(tool, opts)
+registerHook(events, handler, opts)
+registerHttpRoute(params)
+registerChannel(registration)
+registerGatewayMethod(method, handler)
+registerCli(registrar, opts)
+registerService(service)
+registerCommand(command)
+registerContextEngine(id, factory)
+resolvePath(input) : string
+on(hookName, handler, opts)
}
class HookRunner {
+runBeforeModelResolve(...)
+runBeforePromptBuild(...)
+runBeforeAgentStart(...)
+runLlmInput(...)
+runLlmOutput(...)
+runAgentEnd(...)
+runBeforeCompaction(...)
+runAfterCompaction(...)
+runBeforeReset(...)
+runMessageReceived(...)
+runMessageSending(...)
+runMessageSent(...)
+runBeforeToolCall(...)
+runAfterToolCall(...)
+runToolResultPersist(...)
+runBeforeMessageWrite(...)
+runSessionStart(...)
+runSessionEnd(...)
+runSubagentSpawning(...)
+runSubagentDeliveryTarget(...)
+runSubagentSpawned(...)
+runSubagentEnded(...)
+runGatewayStart(...)
+runGatewayStop(...)
+hasHooks(hookName)
+getHookCount(hookName)
}
OpenClawPluginApi --> HookRunner : "使用"
```

图表来源
- [src/plugins/types.ts](file://src/plugins/types.ts#L263-L306)
- [src/plugins/hooks.ts](file://src/plugins/hooks.ts#L126-L760)

章节来源
- [src/plugins/types.ts](file://src/plugins/types.ts#L248-L306)
- [src/plugins/hooks.ts](file://src/plugins/hooks.ts#L126-L760)

### 组件 B：工具注册与解析
- 解析流程：
  - 读取插件配置，若禁用则跳过发现。
  - 加载插件注册表，遍历工具注册项。
  - 对工厂产出的工具列表进行去重与冲突检查（含插件 ID 与核心工具名冲突）。
  - 可选工具按白名单过滤（支持插件 ID、工具名、组别）。
  - 标注工具来源插件与可选属性，收集诊断信息。
- 关键点：避免名称冲突、支持可选工具白名单、弱引用存储工具元数据。

```mermaid
flowchart TD
Start(["开始"]) --> CheckCfg["读取并归一化插件配置"]
CheckCfg --> Enabled{"插件启用？"}
Enabled --> |否| ReturnEmpty["返回空工具集"]
Enabled --> |是| LoadReg["加载插件注册表"]
LoadReg --> Iterate["遍历工具注册项"]
Iterate --> Factory["调用工厂产出工具"]
Factory --> FilterOpt{"是否可选工具？"}
FilterOpt --> |是| Whitelist["按白名单过滤"]
FilterOpt --> |否| KeepAll["保留全部"]
Whitelist --> Conflict{"名称冲突？"}
KeepAll --> Conflict
Conflict --> |是| Diagnose["记录诊断并跳过"]
Conflict --> |否| Meta["标注来源与可选属性"]
Meta --> Collect["收集工具"]
Collect --> Next["下一个注册项"]
Next --> Iterate
Iterate --> Done(["完成"])
ReturnEmpty --> Done
```

图表来源
- [src/plugins/tools.ts](file://src/plugins/tools.ts#L45-L139)

章节来源
- [src/plugins/tools.ts](file://src/plugins/tools.ts#L45-L139)

### 组件 C：注册表与 API 构造
- 注册表职责：
  - 统一管理工具、钩子、通道、提供方、网关方法、HTTP 路由、CLI、服务、命令等。
  - 对重复注册、冲突路径、未知钩子名等进行诊断与拦截。
  - 生成插件专属 API，注入运行时、配置、日志器与路径解析。
- API 构造：
  - 将注册表状态映射为 OpenClawPluginApi 的具体方法。
  - 支持 typed hook 策略（如禁止提示注入）。

```mermaid
classDiagram
class PluginRegistry {
+plugins : PluginRecord[]
+tools : PluginToolRegistration[]
+hooks : PluginHookRegistration[]
+typedHooks : TypedPluginHookRegistration[]
+channels : PluginChannelRegistration[]
+providers : PluginProviderRegistration[]
+gatewayHandlers : GatewayRequestHandlers
+httpRoutes : PluginHttpRouteRegistration[]
+cliRegistrars : PluginCliRegistration[]
+services : PluginServiceRegistration[]
+commands : PluginCommandRegistration[]
+diagnostics : PluginDiagnostic[]
}
class RegistryAPI {
+createApi(record, params)
+registerTool(...)
+registerHook(...)
+registerHttpRoute(...)
+registerChannel(...)
+registerProvider(...)
+registerGatewayMethod(...)
+registerCli(...)
+registerService(...)
+registerCommand(...)
+registerTypedHook(...)
}
PluginRegistry --> RegistryAPI : "构造 API"
```

图表来源
- [src/plugins/registry.ts](file://src/plugins/registry.ts#L129-L142)
- [src/plugins/registry.ts](file://src/plugins/registry.ts#L575-L624)

章节来源
- [src/plugins/registry.ts](file://src/plugins/registry.ts#L185-L624)

### 组件 D：HTTP 路由注册与路径规范化
- 路径规范化：确保路径以斜杠开头，缺失时回退到备用路径。
- 冲突检测：基于精确匹配或前缀匹配，拒绝与现有路由冲突且认证方式不一致的注册。
- 替换策略：支持替换已有路由，但需同所有者一致。
- 返回注销函数：便于在插件卸载时移除路由。

```mermaid
flowchart TD
A["输入: path/fallbackPath/auth/match"] --> N["规范化路径"]
N --> Empty{"路径为空？"}
Empty --> |是| Warn["记录警告并返回空注销函数"]
Empty --> |否| CheckOverlap["查找重叠路由"]
CheckOverlap --> Overlap{"认证冲突？"}
Overlap --> |是| Deny["拒绝并记录冲突详情"]
Overlap --> |否| Exists{"已存在相同路径？"}
Exists --> |是| Replace{"允许替换？"}
Replace --> |否| Deny2["拒绝并记录拥有者"]
Replace --> |是| Owner{"所有者一致？"}
Owner --> |否| Deny3["拒绝替换"]
Owner --> |是| Update["更新路由并记录替换"]
Exists --> |否| Add["新增路由并计数+1"]
Warn --> End(["结束"])
Deny --> End
Deny2 --> End
Deny3 --> End
Update --> End
Add --> End
```

图表来源
- [src/plugins/http-registry.ts](file://src/plugins/http-registry.ts#L12-L92)
- [src/plugins/http-path.ts](file://src/plugins/http-path.ts#L1-L15)

章节来源
- [src/plugins/http-registry.ts](file://src/plugins/http-registry.ts#L12-L92)
- [src/plugins/http-path.ts](file://src/plugins/http-path.ts#L1-L15)

### 组件 E：运行时封装与日志器桥接
- 将外部 LoggerLike 适配为 SDK 运行时环境，提供 log/error 接口与可控的 exit 语义。
- 支持在不可用退出场景下提供默认错误消息。

章节来源
- [src/plugin-sdk/runtime.ts](file://src/plugin-sdk/runtime.ts#L9-L44)

### 组件 F：配置模式与清单规范
- 空配置模式：提供空对象校验器与 JSON Schema，适用于无需配置的插件。
- 插件清单（openclaw.plugin.json）：
  - 必填：id、configSchema。
  - 可选：kind、channels、providers、skills、name、description、uiHints、version。
  - 校验要求：必须提供 JSON Schema；未知 channels.* 与未知插件 id 视为错误；禁用插件保留配置并告警。
  - 特殊种类：通过 plugins.slots.* 选择 exclusive kind（如 memory、context-engine）。

章节来源
- [src/plugins/config-schema.ts](file://src/plugins/config-schema.ts#L13-L33)
- [docs/plugins/manifest.md](file://docs/plugins/manifest.md#L18-L76)

## 依赖关系分析
- 模块耦合：
  - 插件 API 依赖注册表与运行时类型；钩子运行器依赖注册表与内部钩子系统；工具解析依赖插件加载与配置状态；HTTP 注册依赖路径规范化与重叠检测。
- 外部依赖：
  - Node 内置模块（如 path、util）用于路径解析与格式化。
  - 第三方类型（AgentMessage、Command 等）来自项目内共享类型。
- 循环依赖风险：
  - 注册表与钩子系统通过“注册后统一运行”的模式降低循环依赖概率；API 构造仅在加载阶段一次性生成，避免运行期循环。

```mermaid
graph LR
TYPES["插件类型定义"] --> REG["注册表"]
REG --> API["OpenClawPluginApi"]
API --> HOOKS["钩子运行器"]
API --> HTTP["HTTP 注册"]
API --> TOOLS["工具解析"]
HTTP --> PATH["路径规范化"]
REG --> RUNTIME["运行时类型"]
RUNTIME --> API
```

图表来源
- [src/plugins/types.ts](file://src/plugins/types.ts#L1-L800)
- [src/plugins/registry.ts](file://src/plugins/registry.ts#L1-L625)
- [src/plugins/hooks.ts](file://src/plugins/hooks.ts#L1-L763)
- [src/plugins/http-registry.ts](file://src/plugins/http-registry.ts#L1-L93)
- [src/plugins/http-path.ts](file://src/plugins/http-path.ts#L1-L15)
- [src/plugins/tools.ts](file://src/plugins/tools.ts#L1-L140)
- [src/plugins/runtime/types.ts](file://src/plugins/runtime/types.ts#L1-L64)

章节来源
- [src/plugins/types.ts](file://src/plugins/types.ts#L1-L800)
- [src/plugins/registry.ts](file://src/plugins/registry.ts#L1-L625)

## 性能考量
- 并行执行：消息收发、LLM 输入/输出、会话开始/结束、工具调用后阶段等采用并行触发，提升吞吐。
- 顺序合并：消息发送、工具调用、子代理路由等按优先级顺序执行并合并结果，保证确定性与一致性。
- 同步钩子：tool_result_persist 与 before_message_write 为同步钩子，避免异步开销，保障热路径性能。
- 工具解析热路径短路：当插件被禁用时直接返回空集合，避免昂贵的动态加载与 JIT 初始化。
- 路由冲突早发现：HTTP 注册阶段即进行冲突与认证一致性检查，减少运行期错误与回滚成本。

章节来源
- [src/plugins/hooks.ts](file://src/plugins/hooks.ts#L203-L264)
- [src/plugins/hooks.ts](file://src/plugins/hooks.ts#L474-L522)
- [src/plugins/tools.ts](file://src/plugins/tools.ts#L51-L57)
- [src/plugins/http-registry.ts](file://src/plugins/http-registry.ts#L36-L48)

## 故障排查指南
- 钩子错误处理：
  - 钩子运行器支持 catchErrors，默认记录错误而不中断流程；可通过选项切换抛错行为。
  - 对于同步钩子（tool_result_persist、before_message_write），若返回 Promise 将被忽略并记录警告或抛错。
- HTTP 路由冲突：
  - 若认证方式不一致或所有者不一致，注册将被拒绝；请检查路径、匹配模式与所有者标识。
- 工具冲突：
  - 插件 ID 与核心工具名冲突、工具名重复均会被记录诊断并跳过；请调整命名或白名单。
- 清单与配置：
  - 缺失 openclaw.plugin.json 或 JSON Schema 不合法会导致验证失败；请遵循清单规范并提供严格 schema。

章节来源
- [src/plugins/hooks.ts](file://src/plugins/hooks.ts#L184-L197)
- [src/plugins/hooks.ts](file://src/plugins/hooks.ts#L494-L504)
- [src/plugins/http-registry.ts](file://src/plugins/http-registry.ts#L36-L48)
- [src/plugins/tools.ts](file://src/plugins/tools.ts#L77-L88)
- [docs/plugins/manifest.md](file://docs/plugins/manifest.md#L53-L62)

## 结论
OpenClaw 插件 SDK 通过清晰的 API 边界、严格的清单与配置校验、灵活的生命周期钩子与工具注册机制，以及高效的运行时调度，为插件生态提供了高扩展性与强健性。遵循本文档的接口规范、最佳实践与安全指南，可显著提升插件质量与稳定性。

## 附录

### A. 插件开发示例（步骤指引）
- 创建 openclaw.plugin.json（至少包含 id 与 configSchema）。
- 实现插件模块，导出 OpenClawPluginDefinition 或函数式定义，在 register/activate 中调用 OpenClawPluginApi 完成注册。
- 使用 registerTool 注册工具；使用 registerHook 注册事件钩子；使用 registerHttpRoute 注册 HTTP 路由；使用 registerCommand 注册命令；使用 registerService 注册后台服务；使用 registerChannel 注册通道适配器；使用 registerProvider 注册模型提供方；使用 registerContextEngine 注册上下文引擎。
- 使用 emptyPluginConfigSchema 或自定义 JSON Schema 作为 configSchema。
- 使用 resolvePath 解析用户路径；使用 runtime 提供的日志与退出语义。

章节来源
- [src/plugins/types.ts](file://src/plugins/types.ts#L248-L306)
- [src/plugins/config-schema.ts](file://src/plugins/config-schema.ts#L13-L33)
- [src/plugin-sdk/index.ts](file://src/plugin-sdk/index.ts#L125-L131)

### B. 最佳实践
- 钩子优先级：通过 on(hookName, handler, { priority }) 控制执行顺序；对需要最终裁决的钩子（如消息发送、工具调用）合理设置优先级。
- 工具白名单：可选工具通过 allowlist 精准控制；避免与核心工具名冲突。
- HTTP 路由：尽量使用精确匹配；避免与已有路由重叠；跨认证方式的路由需谨慎。
- 配置校验：始终提供 JSON Schema；保持 uiHints 与字段标签一致。
- 日志与诊断：利用插件诊断系统记录错误与警告；在钩子运行器中开启 catchErrors 以避免中断。

章节来源
- [src/plugins/registry.ts](file://src/plugins/registry.ts#L519-L566)
- [src/plugins/tools.ts](file://src/plugins/tools.ts#L26-L43)
- [src/plugins/http-registry.ts](file://src/plugins/http-registry.ts#L36-L48)
- [src/plugins/hooks.ts](file://src/plugins/hooks.ts#L105-L109)

### C. 安全指南
- HTTP 路由认证：区分 gateway 与 plugin 两种认证方式；避免暴露敏感端点。
- SSRF 与主机白名单：结合 fetch-guard 与 hostname allowlist 策略限制网络访问。
- 钩子同步约束：tool_result_persist 与 before_message_write 必须为同步处理，防止异步竞态。
- 退出语义：通过运行时封装提供可控的 exit 行为，避免异常中断导致资源泄漏。

章节来源
- [src/plugins/http-registry.ts](file://src/plugins/http-registry.ts#L329-L337)
- [src/plugin-sdk/runtime.ts](file://src/plugin-sdk/runtime.ts#L20-L23)
- [src/plugins/hooks.ts](file://src/plugins/hooks.ts#L494-L504)

### D. 打包、分发与更新
- 清单与 schema：每个插件必须提供 openclaw.plugin.json 与 JSON Schema。
- 依赖与构建：若涉及原生模块，需在文档中说明构建步骤与包管理器要求。
- 更新策略：通过版本号与 slots 选择 exclusive kind；更新时注意兼容性与 schema 变更。

章节来源
- [docs/plugins/manifest.md](file://docs/plugins/manifest.md#L64-L76)