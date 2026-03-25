# 插件 SDK 架构

<cite>
**本文档引用的文件**
- [src/plugin-sdk/index.ts](file://src/plugin-sdk/index.ts)
- [src/plugin-sdk/runtime.ts](file://src/plugin-sdk/runtime.ts)
- [src/plugins/loader.ts](file://src/plugins/loader.ts)
- [src/plugins/types.ts](file://src/plugins/types.ts)
- [src/plugins/runtime/types.ts](file://src/plugins/runtime/types.ts)
- [src/plugins/manifest.ts](file://src/plugins/manifest.ts)
- [src/plugins/registry.ts](file://src/plugins/registry.ts)
- [src/plugins/discovery.ts](file://src/plugins/discovery.ts)
- [src/plugins/runtime/index.ts](file://src/plugins/runtime/index.ts)
- [extensions/diffs/openclaw.plugin.json](file://extensions/diffs/openclaw.plugin.json)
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

## 简介
本文件系统性阐述 OpenClaw 插件 SDK 的架构设计与实现细节，覆盖插件生命周期管理、注册机制、运行时注入、与主系统的交互方式、API 接口设计与数据流，以及插件类型分类与集成模式。目标是帮助开发者快速理解并高效扩展插件生态。

## 项目结构
OpenClaw 将插件 SDK 的入口与能力导出集中在 `src/plugin-sdk/` 目录，核心加载与运行时在 `src/plugins/` 下实现，典型插件示例位于 `extensions/` 目录中。下图展示关键模块之间的组织关系：

```mermaid
graph TB
subgraph "插件 SDK 入口"
SDK[index.ts]
Runtime[runtime.ts]
end
subgraph "插件子系统"
Loader[loader.ts]
Discovery[discovery.ts]
Registry[registry.ts]
Manifest[manifest.ts]
RuntimeIdx[runtime/index.ts]
RTTypes[runtime/types.ts]
Types[types.ts]
end
subgraph "示例插件"
Diffs[diffs/openclaw.plugin.json]
end
SDK --> Loader
Loader --> Discovery
Loader --> Manifest
Loader --> Registry
Loader --> RuntimeIdx
RuntimeIdx --> RTTypes
Registry --> Types
Diffs --> Manifest
```

**图表来源**
- [src/plugin-sdk/index.ts](file://src/plugin-sdk/index.ts#L1-L806)
- [src/plugin-sdk/runtime.ts](file://src/plugin-sdk/runtime.ts#L1-L45)
- [src/plugins/loader.ts](file://src/plugins/loader.ts#L1-L829)
- [src/plugins/discovery.ts](file://src/plugins/discovery.ts#L1-L712)
- [src/plugins/registry.ts](file://src/plugins/registry.ts#L1-L625)
- [src/plugins/manifest.ts](file://src/plugins/manifest.ts#L1-L199)
- [src/plugins/runtime/index.ts](file://src/plugins/runtime/index.ts#L1-L68)
- [src/plugins/runtime/types.ts](file://src/plugins/runtime/types.ts#L1-L64)
- [src/plugins/types.ts](file://src/plugins/types.ts#L1-L893)
- [extensions/diffs/openclaw.plugin.json](file://extensions/diffs/openclaw.plugin.json#L1-L183)

**章节来源**
- [src/plugin-sdk/index.ts](file://src/plugin-sdk/index.ts#L1-L806)
- [src/plugins/loader.ts](file://src/plugins/loader.ts#L1-L829)
- [src/plugins/discovery.ts](file://src/plugins/discovery.ts#L1-L712)
- [src/plugins/registry.ts](file://src/plugins/registry.ts#L1-L625)
- [src/plugins/manifest.ts](file://src/plugins/manifest.ts#L1-L199)
- [src/plugins/runtime/index.ts](file://src/plugins/runtime/index.ts#L1-L68)
- [src/plugins/runtime/types.ts](file://src/plugins/runtime/types.ts#L1-L64)
- [src/plugins/types.ts](file://src/plugins/types.ts#L1-L893)
- [extensions/diffs/openclaw.plugin.json](file://extensions/diffs/openclaw.plugin.json#L1-L183)

## 核心组件
- 插件定义与 API：通过统一的插件定义接口与 OpenClawPluginApi，插件可注册工具、钩子、HTTP 路由、通道适配器、网关方法、CLI 命令、服务、上下文引擎等。
- 加载器：负责发现候选插件、校验路径安全、解析清单、验证配置、按策略启用/禁用、延迟初始化运行时、执行注册回调。
- 注册表：集中管理已加载插件及其注册项（工具、钩子、HTTP 路由、通道、提供方、服务、命令），并进行冲突检测与诊断记录。
- 运行时：为插件提供版本、配置、系统、媒体、TTS/STT、工具、通道、事件、日志、状态目录等能力；在非请求期间提供“不可用”占位以避免误用。
- 清单与发现：支持 openclaw.plugin.json 清单与 package.json 扩展元数据，自动扫描多源路径（工作区、全局、捆绑）并进行安全检查。

**章节来源**
- [src/plugins/types.ts](file://src/plugins/types.ts#L248-L306)
- [src/plugins/loader.ts](file://src/plugins/loader.ts#L447-L800)
- [src/plugins/registry.ts](file://src/plugins/registry.ts#L185-L625)
- [src/plugins/runtime/index.ts](file://src/plugins/runtime/index.ts#L48-L65)
- [src/plugins/manifest.ts](file://src/plugins/manifest.ts#L45-L119)
- [src/plugins/discovery.ts](file://src/plugins/discovery.ts#L618-L712)

## 架构总览
下图展示从启动到插件注册完成的端到端流程，包括安全边界、配置校验与运行时注入的关键节点：

```mermaid
sequenceDiagram
participant Boot as "启动器"
participant Loader as "插件加载器"
participant Disc as "插件发现"
participant Man as "清单加载"
participant Reg as "注册表"
participant Rt as "运行时"
participant Plug as "插件模块"
Boot->>Loader : 初始化加载参数
Loader->>Disc : 发现候选插件
Disc-->>Loader : 候选列表+诊断
Loader->>Man : 解析 openclaw.plugin.json
Man-->>Loader : 清单信息
Loader->>Loader : 安全校验/路径检查
Loader->>Rt : 按需创建运行时
Loader->>Reg : 创建 API 并注册
Loader->>Plug : 调用 register/activate
Plug-->>Reg : 注册工具/钩子/路由/通道等
Reg-->>Boot : 返回注册结果与诊断
```

**图表来源**
- [src/plugins/loader.ts](file://src/plugins/loader.ts#L447-L800)
- [src/plugins/discovery.ts](file://src/plugins/discovery.ts#L618-L712)
- [src/plugins/manifest.ts](file://src/plugins/manifest.ts#L45-L119)
- [src/plugins/registry.ts](file://src/plugins/registry.ts#L575-L625)
- [src/plugins/runtime/index.ts](file://src/plugins/runtime/index.ts#L48-L65)

## 详细组件分析

### 组件一：插件加载与生命周期
- 发现阶段：扫描工作区、全局、捆绑与显式路径，支持 package.json 扩展入口与默认入口文件，过滤无效目录，记录诊断信息。
- 安全校验：严格限制插件根目录边界，拒绝硬链接、越界路径、世界可写权限与可疑所有权，确保只加载可信代码。
- 配置校验：基于清单中的 JSON Schema 对插件配置进行验证，错误即刻阻断并记录。
- 启用策略：根据允许白名单、内存槽位策略与测试环境默认策略决定是否启用插件。
- 注册阶段：创建 API，调用插件导出的 register/activate，收集注册项并更新注册表。
- 运行时注入：采用惰性代理运行时，仅在首次访问时创建，避免无谓的重依赖加载。

```mermaid
flowchart TD
Start([开始]) --> Discover["发现候选插件"]
Discover --> Validate["安全校验<br/>边界/权限/所有权"]
Validate --> ParseManifest["解析清单<br/>openclaw.plugin.json"]
ParseManifest --> ValidateCfg["配置 Schema 校验"]
ValidateCfg --> EnablePolicy{"启用策略?<br/>白名单/内存槽位/测试默认"}
EnablePolicy --> |否| Disabled["标记为 disabled 并记录原因"]
EnablePolicy --> |是| CreateRuntime["惰性创建运行时"]
CreateRuntime --> CreateAPI["创建插件 API"]
CreateAPI --> CallRegister["调用 register/activate"]
CallRegister --> Collect["收集注册项<br/>工具/钩子/路由/通道等"]
Collect --> Done([完成])
Disabled --> Done
```

**图表来源**
- [src/plugins/discovery.ts](file://src/plugins/discovery.ts#L618-L712)
- [src/plugins/loader.ts](file://src/plugins/loader.ts#L569-L800)
- [src/plugins/manifest.ts](file://src/plugins/manifest.ts#L45-L119)
- [src/plugins/registry.ts](file://src/plugins/registry.ts#L575-L625)

**章节来源**
- [src/plugins/discovery.ts](file://src/plugins/discovery.ts#L1-L712)
- [src/plugins/loader.ts](file://src/plugins/loader.ts#L1-L829)
- [src/plugins/manifest.ts](file://src/plugins/manifest.ts#L1-L199)
- [src/plugins/registry.ts](file://src/plugins/registry.ts#L1-L625)

### 组件二：插件注册表与 API
- 注册表职责：维护插件清单、工具工厂、钩子条目、HTTP 路由、通道适配器、提供方、服务、命令与诊断信息；提供冲突检测与重复注册拦截。
- API 设计：向插件暴露统一的注册方法，包括工具、钩子、HTTP 路由、通道、网关方法、CLI、服务、命令、上下文引擎等；提供路径解析与 typed hook 注册。
- 类型约束：严格的类型定义确保钩子名称、事件集合与结果字段一致，保障扩展稳定性。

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
+registerTool()
+registerHook()
+registerHttpRoute()
+registerChannel()
+registerGatewayMethod()
+registerCli()
+registerService()
+registerCommand()
+registerContextEngine()
+resolvePath()
+on()
}
PluginRegistry --> OpenClawPluginApi : "创建 API"
```

**图表来源**
- [src/plugins/registry.ts](file://src/plugins/registry.ts#L129-L142)
- [src/plugins/registry.ts](file://src/plugins/registry.ts#L575-L625)
- [src/plugins/types.ts](file://src/plugins/types.ts#L263-L306)

**章节来源**
- [src/plugins/registry.ts](file://src/plugins/registry.ts#L1-L625)
- [src/plugins/types.ts](file://src/plugins/types.ts#L1-L893)

### 组件三：运行时系统与子代理
- 运行时能力：版本号、配置、系统、媒体、TTS/STT、工具、通道、事件、日志、状态目录等；在非请求期间提供“不可用”占位，防止误用。
- 子代理接口：支持运行、等待、获取会话消息、删除会话等操作，用于派生子任务或会话管理。
- 惰性初始化：仅在首次访问时创建实际运行时，减少启动开销。

```mermaid
classDiagram
class PluginRuntime {
+version : string
+config
+subagent
+system
+media
+tts
+stt
+tools
+channel
+events
+logging
+state
}
class SubagentRunParams {
+sessionKey : string
+message : string
+extraSystemPrompt? : string
+lane? : string
+deliver? : boolean
+idempotencyKey? : string
}
class SubagentRunResult {
+runId : string
}
PluginRuntime --> SubagentRunParams : "run()"
PluginRuntime --> SubagentRunResult : "run()"
```

**图表来源**
- [src/plugins/runtime/index.ts](file://src/plugins/runtime/index.ts#L48-L65)
- [src/plugins/runtime/types.ts](file://src/plugins/runtime/types.ts#L8-L63)

**章节来源**
- [src/plugins/runtime/index.ts](file://src/plugins/runtime/index.ts#L1-L68)
- [src/plugins/runtime/types.ts](file://src/plugins/runtime/types.ts#L1-L64)

### 组件四：插件清单与配置
- 清单格式：openclaw.plugin.json 必须包含 id 与 configSchema，可选 name/description/version/kind/channels/providers/skills/uiHints。
- 配置校验：使用 JSON Schema 对插件配置进行强类型校验，错误信息汇总到诊断。
- 包装元数据：支持 package.json 中的扩展元数据，用于安装与选择逻辑。

```mermaid
flowchart TD
LoadManifest["加载 openclaw.plugin.json"] --> ValidateSchema{"存在 configSchema?"}
ValidateSchema --> |否| Fail["失败: 缺少 configSchema"]
ValidateSchema --> |是| Parse["解析清单字段"]
Parse --> BuildUI["构建 UI 提示"]
BuildUI --> Done([完成])
```

**图表来源**
- [src/plugins/manifest.ts](file://src/plugins/manifest.ts#L45-L119)

**章节来源**
- [src/plugins/manifest.ts](file://src/plugins/manifest.ts#L1-L199)
- [extensions/diffs/openclaw.plugin.json](file://extensions/diffs/openclaw.plugin.json#L1-L183)

## 依赖关系分析
- 松耦合：插件通过 API 注册，不直接依赖主系统内部实现；注册表统一管理注册项，避免循环依赖。
- 外部依赖：Jiti 动态导入、边界文件读取、路径安全工具、钩子系统、网关方法类型等。
- 冲突检测：HTTP 路由重叠、网关方法重复、提供方重复、命令重复等均在注册阶段被拦截并记录诊断。

```mermaid
graph LR
Loader["loader.ts"] --> Discovery["discovery.ts"]
Loader --> Manifest["manifest.ts"]
Loader --> Registry["registry.ts"]
Loader --> RuntimeIdx["runtime/index.ts"]
Registry --> Types["types.ts"]
RuntimeIdx --> RTTypes["runtime/types.ts"]
```

**图表来源**
- [src/plugins/loader.ts](file://src/plugins/loader.ts#L1-L829)
- [src/plugins/discovery.ts](file://src/plugins/discovery.ts#L1-L712)
- [src/plugins/manifest.ts](file://src/plugins/manifest.ts#L1-L199)
- [src/plugins/registry.ts](file://src/plugins/registry.ts#L1-L625)
- [src/plugins/runtime/index.ts](file://src/plugins/runtime/index.ts#L1-L68)
- [src/plugins/runtime/types.ts](file://src/plugins/runtime/types.ts#L1-L64)
- [src/plugins/types.ts](file://src/plugins/types.ts#L1-L893)

**章节来源**
- [src/plugins/loader.ts](file://src/plugins/loader.ts#L1-L829)
- [src/plugins/registry.ts](file://src/plugins/registry.ts#L1-L625)

## 性能考虑
- 惰性运行时：仅在首次访问时创建运行时，避免不必要的重依赖加载，显著降低启动成本。
- 发现缓存：插件发现结果带 TTL 缓存，减少频繁扫描带来的 IO 开销。
- 异步与并行：注册阶段对每个插件独立处理，充分利用异步能力；部分钩子事件可在后台异步处理而不阻塞主流程。
- 资源隔离：HTTP 路由与网关方法冲突检测在注册阶段完成，避免运行期资源竞争。

[本节为通用指导，无需特定文件引用]

## 故障排除指南
- 插件未加载：检查 openclaw.plugin.json 是否存在且包含有效 configSchema；确认路径未越界、权限正常、所有权符合预期。
- 配置校验失败：根据诊断信息修正 JSON Schema 不匹配项；查看插件配置键值范围与枚举值。
- 注册冲突：HTTP 路由重叠、网关方法重复、提供方重复、命令重复等会在诊断中明确提示，按提示调整。
- 运行时不可用：子代理相关方法仅在网关请求期间可用，非请求期间调用会抛出错误；请在合适的生命周期内使用。

**章节来源**
- [src/plugins/loader.ts](file://src/plugins/loader.ts#L256-L284)
- [src/plugins/registry.ts](file://src/plugins/registry.ts#L318-L400)
- [src/plugins/runtime/index.ts](file://src/plugins/runtime/index.ts#L31-L42)

## 结论
OpenClaw 插件 SDK 通过清晰的生命周期、严格的注册与安全校验、完善的运行时注入与类型约束，构建了高扩展性与高可靠性的插件生态。开发者可通过统一的 API 快速扩展工具、钩子、HTTP 路由、通道适配器、网关方法、CLI 命令、服务与上下文引擎，同时获得完善的诊断与冲突检测能力，确保系统稳定运行。