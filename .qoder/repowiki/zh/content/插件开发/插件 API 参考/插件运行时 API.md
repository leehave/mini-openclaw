# 插件运行时 API

<cite>
**本文引用的文件**
- [src/plugins/runtime/index.ts](file://src/plugins/runtime/index.ts)
- [src/plugins/runtime/types.ts](file://src/plugins/runtime/types.ts)
- [src/plugins/runtime/types-core.ts](file://src/plugins/runtime/types-core.ts)
- [src/plugins/runtime/runtime-system.ts](file://src/plugins/runtime/runtime-system.ts)
- [src/plugins/runtime/runtime-tools.ts](file://src/plugins/runtime/runtime-tools.ts)
- [src/plugins/runtime/runtime-channel.ts](file://src/plugins/runtime/runtime-channel.ts)
- [src/plugins/runtime/runtime-events.ts](file://src/plugins/runtime/runtime-events.ts)
- [src/plugins/runtime/runtime-config.ts](file://src/plugins/runtime/runtime-config.ts)
- [src/plugins/runtime/runtime-whatsapp.ts](file://src/plugins/runtime/runtime-whatsapp.ts)
- [src/plugins/runtime/types.contract.test.ts](file://src/plugins/runtime/types.contract.test.ts)
- [src/plugins/runtime/index.test.ts](file://src/plugins/runtime/index.test.ts)
- [src/agents/tools/sessions-spawn-tool.ts](file://src/agents/tools/sessions-spawn-tool.ts)
- [src/auto-reply/reply/commands-subagents/action-send.ts](file://src/auto-reply/reply/commands-subagents/action-send.ts)
- [src/agents/subagent-registry.ts](file://src/agents/subagent-registry.ts)
- [src/agents/subagent-spawn.ts](file://src/agents/subagent-spawn.ts)
- [src/plugin-sdk/runtime-store.ts](file://src/plugin-sdk/runtime-store.ts)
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
本文件系统化梳理插件运行时 API，聚焦以下能力：
- 插件生命周期管理：运行时实例创建、版本与状态目录解析、事件监听注册等
- 会话操作：文本分块、回复派发、路由、配对、媒体存取、活动记录、会话元数据记录与查询
- 工具调用：内存检索工具、命令行工具注册、系统命令执行与心跳触发
- 子代理（Subagent）管理：运行、等待、会话消息查询、会话删除等

目标是帮助开发者准确理解 PluginRuntime 的方法签名、参数类型、返回值与使用约束，并提供错误处理模式、异步管理与性能优化建议。

## 项目结构
围绕插件运行时的核心模块如下：
- 运行时入口与聚合：创建运行时对象，组合各子域功能
- 类型定义：统一声明运行时 API 的结构与参数
- 子域实现：系统、工具、通道、事件、配置、日志、状态目录等
- 子代理运行时：在网关请求上下文内可用的子代理能力
- 测试与契约：类型契约校验与行为测试

```mermaid
graph TB
A["运行时入口<br/>createPluginRuntime"] --> B["核心类型<br/>PluginRuntimeCore"]
A --> C["子域实现<br/>runtime-system.ts"]
A --> D["工具域<br/>runtime-tools.ts"]
A --> E["通道域<br/>runtime-channel.ts"]
A --> F["事件域<br/>runtime-events.ts"]
A --> G["配置域<br/>runtime-config.ts"]
A --> H["子代理运行时<br/>types.ts + index.ts"]
H --> I["子代理通道域<br/>runtime-whatsapp.ts"]
```

图表来源
- [src/plugins/runtime/index.ts](file://src/plugins/runtime/index.ts#L48-L65)
- [src/plugins/runtime/types.ts](file://src/plugins/runtime/types.ts#L51-L63)
- [src/plugins/runtime/runtime-system.ts](file://src/plugins/runtime/runtime-system.ts#L7-L14)
- [src/plugins/runtime/runtime-tools.ts](file://src/plugins/runtime/runtime-tools.ts#L5-L11)
- [src/plugins/runtime/runtime-channel.ts](file://src/plugins/runtime/runtime-channel.ts#L119-L264)
- [src/plugins/runtime/runtime-events.ts](file://src/plugins/runtime/runtime-events.ts#L5-L10)
- [src/plugins/runtime/runtime-config.ts](file://src/plugins/runtime/runtime-config.ts#L4-L8)
- [src/plugins/runtime/runtime-whatsapp.ts](file://src/plugins/runtime/runtime-whatsapp.ts#L92-L109)

章节来源
- [src/plugins/runtime/index.ts](file://src/plugins/runtime/index.ts#L1-L68)
- [src/plugins/runtime/types.ts](file://src/plugins/runtime/types.ts#L1-L64)

## 核心组件
- PluginRuntime 聚合对象：由入口函数创建，包含版本号、配置、系统、媒体、TTS/STT、工具、通道、事件、日志、状态目录等能力
- PluginRuntimeCore：运行时核心能力集合，定义了所有可访问的子域与方法签名
- 子代理运行时：在非网关请求上下文中默认不可用，仅在网关请求期间激活

关键点
- 版本解析：通过包信息获取版本字符串，失败时回退为“unknown”
- 子代理不可用时的行为：在非请求上下文中调用子代理方法将抛出错误
- 通道域：按渠道细分（如 Discord、Slack、Telegram、Signal、iMessage、WhatsApp、Line），并提供消息发送、动作处理、探测、权限审计、目录查询等能力

章节来源
- [src/plugins/runtime/index.ts](file://src/plugins/runtime/index.ts#L14-L65)
- [src/plugins/runtime/types-core.ts](file://src/plugins/runtime/types-core.ts#L10-L55)
- [src/plugins/runtime/types.ts](file://src/plugins/runtime/types.ts#L51-L63)

## 架构总览
下图展示运行时对象的组成与依赖关系：

```mermaid
classDiagram
class PluginRuntime {
+string version
+config
+system
+media
+tts
+stt
+tools
+channel
+events
+logging
+state
+subagent
}
class PluginRuntimeCore {
+version : string
+config
+system
+media
+tts
+stt
+tools
+events
+logging
+state
}
class SubagentRuntime {
+run(params) Promise~SubagentRunResult~
+waitForRun(params) Promise~SubagentWaitResult~
+getSessionMessages(params) Promise~SubagentGetSessionMessagesResult~
+getSession(params) Promise~SubagentGetSessionResult~
+deleteSession(params) Promise~void~
}
PluginRuntime --> PluginRuntimeCore : "聚合"
PluginRuntime --> SubagentRuntime : "可选启用"
```

图表来源
- [src/plugins/runtime/types.ts](file://src/plugins/runtime/types.ts#L51-L63)
- [src/plugins/runtime/types-core.ts](file://src/plugins/runtime/types-core.ts#L10-L55)

## 详细组件分析

### PluginRuntime 类与方法清单
- 版本：只读字符串，用于标识运行时版本
- 配置：加载与写入配置文件
- 系统：事件入队、心跳触发、带超时的命令执行、原生依赖提示格式化
- 媒体：加载 Web 媒体、检测 MIME、根据 MIME 推断媒体类型、音频兼容性判断、图像元数据、图片压缩
- TTS/STT：电话级 TTS、音频文件转写
- 工具：内存检索工具、内存搜索工具、注册内存 CLI
- 通道：文本分块、回复派发、路由、配对、媒体存取、活动记录、会话元数据、提及、反应、群组策略、去抖动、命令授权、各渠道消息发送与监控
- 事件：代理事件监听、会话转录更新监听
- 日志：是否输出详细日志、子日志器创建
- 状态：状态目录解析
- 子代理：运行、等待、查询会话消息、会话删除（在网关请求上下文中可用）

章节来源
- [src/plugins/runtime/types-core.ts](file://src/plugins/runtime/types-core.ts#L10-L55)
- [src/plugins/runtime/types.ts](file://src/plugins/runtime/types.ts#L51-L63)

### 子代理运行时 API
- run(params)
  - 参数：会话键、消息、可选扩展系统提示、通道、投递开关、幂等键
  - 返回：运行 ID
- waitForRun(params)
  - 参数：运行 ID、可选超时毫秒
  - 返回：状态（成功/错误/超时）、错误信息（如有）
- getSessionMessages(params)
  - 参数：会话键、可选限制条数
  - 返回：消息数组
- getSession(params)（已弃用）
  - 行为：等同 getSessionMessages
- deleteSession(params)
  - 参数：会话键、可选删除转录
  - 返回：无

使用约束
- 在非网关请求上下文中，子代理方法将抛出错误；需在请求处理期间使用

章节来源
- [src/plugins/runtime/types.ts](file://src/plugins/runtime/types.ts#L8-L49)
- [src/plugins/runtime/index.ts](file://src/plugins/runtime/index.ts#L31-L42)

### 通道域 API（以常见渠道为例）
- 文本：分块、控制命令识别、表格模式转换
- 回复：缓冲式派发、打字模拟、配置解析、上下文收尾、信封格式化
- 路由：构建会话键、解析路由
- 配对：构建配对回复、读取允许列表、插入配对请求
- 媒体：远程媒体抓取、本地保存
- 活动：记录与查询渠道活动
- 会话：存储路径解析、会话更新时间读取、入站会话记录、最后路由更新
- 提及：正则构建、匹配模式
- 反应：是否应添加反应、反应移除
- 群组：策略解析、是否必须提及
- 去抖动：入站去抖动器与延迟解析
- 命令：授权解析、控制命令判定、处理开关
- 渠道能力：Discord、Slack、Telegram、Signal、iMessage、WhatsApp、Line 的消息发送、动作处理、探测、权限审计、目录查询等

章节来源
- [src/plugins/runtime/runtime-channel.ts](file://src/plugins/runtime/runtime-channel.ts#L119-L264)

### 工具域 API
- 内存检索工具：从内存中获取数据
- 内存搜索工具：基于条件搜索内存
- 注册内存 CLI：向 CLI 注册内存相关命令

章节来源
- [src/plugins/runtime/runtime-tools.ts](file://src/plugins/runtime/runtime-tools.ts#L5-L11)

### 系统域 API
- enqueueSystemEvent：入队系统事件
- requestHeartbeatNow：立即请求心跳
- runCommandWithTimeout：带超时的命令执行
- formatNativeDependencyHint：格式化原生依赖提示

章节来源
- [src/plugins/runtime/runtime-system.ts](file://src/plugins/runtime/runtime-system.ts#L7-L14)

### 事件域 API
- onAgentEvent：注册代理事件监听
- onSessionTranscriptUpdate：注册会话转录更新监听

章节来源
- [src/plugins/runtime/runtime-events.ts](file://src/plugins/runtime/runtime-events.ts#L5-L10)

### 配置域 API
- loadConfig：加载配置
- writeConfigFile：写入配置文件

章节来源
- [src/plugins/runtime/runtime-config.ts](file://src/plugins/runtime/runtime-config.ts#L4-L8)

### 日志与状态
- 日志：shouldLogVerbose、getChildLogger
- 状态：resolveStateDir

章节来源
- [src/plugins/runtime/types-core.ts](file://src/plugins/runtime/types-core.ts#L45-L54)

### 子代理运行时实现要点
- 子代理运行注册与生命周期：注册运行、等待超时计算、清理策略、期望完成消息、工作区目录继承等
- 子代理启动流程：主会话别名解析、请求者显示键生成、超时配置应用、线程绑定准备等
- 子代理命令动作：发送消息、等待结束、拉取历史、提取助手文本、停止回复等

章节来源
- [src/agents/subagent-registry.ts](file://src/agents/subagent-registry.ts#L1146-L1183)
- [src/agents/subagent-spawn.ts](file://src/agents/subagent-spawn.ts#L285-L312)
- [src/auto-reply/reply/commands-subagents/action-send.ts](file://src/auto-reply/reply/commands-subagents/action-send.ts#L27-L159)

### 通道域 WhatsApp 子域
- 延迟加载：消息发送、投票发送、Web 登录、QR 登录、登录等待、Web 监控、动作处理等均采用动态导入
- Web 会话：活跃监听器、认证年龄、登出、自 ID 读取与记录、认证存在性检查
- 登录工具：创建 WhatsApp 登录工具

章节来源
- [src/plugins/runtime/runtime-whatsapp.ts](file://src/plugins/runtime/runtime-whatsapp.ts#L12-L109)

### 典型使用场景与流程

#### 会话获取与消息发送（以 Slack 为例）
```mermaid
sequenceDiagram
participant P as "插件"
participant R as "PluginRuntime.channel.slack"
participant S as "Slack 发送器"
P->>R : "resolveChannelAllowlist(...) / resolveUserAllowlist(...)"
R-->>P : "返回允许列表"
P->>R : "sendMessageSlack(...)"
R->>S : "转发发送请求"
S-->>R : "发送结果"
R-->>P : "返回发送结果"
```

图表来源
- [src/plugins/runtime/runtime-channel.ts](file://src/plugins/runtime/runtime-channel.ts#L214-L222)

#### 子代理运行与等待
```mermaid
sequenceDiagram
participant P as "插件"
participant SR as "PluginRuntime.subagent"
participant GW as "网关"
P->>SR : "run({sessionKey, message, ...})"
SR-->>P : "返回 runId"
P->>SR : "waitForRun({runId, timeoutMs})"
alt 成功
SR-->>P : "{status : 'ok'}"
else 超时
SR-->>P : "{status : 'timeout'}"
else 错误
SR-->>P : "{status : 'error', error}"
end
P->>GW : "可选：查询会话消息或删除会话"
```

图表来源
- [src/plugins/runtime/types.ts](file://src/plugins/runtime/types.ts#L52-L61)
- [src/auto-reply/reply/commands-subagents/action-send.ts](file://src/auto-reply/reply/commands-subagents/action-send.ts#L135-L158)

#### 会话消息查询与历史处理
```mermaid
flowchart TD
Start(["开始"]) --> Call["调用 getSessionMessages(sessionKey, limit?)"]
Call --> Resp{"返回消息数组"}
Resp --> |有消息| Strip["过滤工具消息"]
Resp --> |无消息| End(["结束"])
Strip --> Last["取最后一条消息"]
Last --> Reply["生成回复文本"]
Reply --> End
```

图表来源
- [src/auto-reply/reply/commands-subagents/action-send.ts](file://src/auto-reply/reply/commands-subagents/action-send.ts#L149-L158)

## 依赖关系分析
- 运行时入口依赖各子域工厂函数，组合为统一对象
- 子域实现依赖具体业务模块（如通道发送、媒体处理、系统事件、心跳唤醒、进程执行、配置读写等）
- 子代理运行时在非请求上下文中被占位实现，避免误用
- 通道域针对不同渠道进行细粒度导出，便于按需使用

```mermaid
graph LR
IDX["index.ts"] --> SYS["runtime-system.ts"]
IDX --> TOOLS["runtime-tools.ts"]
IDX --> CH["runtime-channel.ts"]
IDX --> EVT["runtime-events.ts"]
IDX --> CFG["runtime-config.ts"]
IDX --> TYPES["types.ts"]
CH --> WHATS["runtime-whatsapp.ts"]
```

图表来源
- [src/plugins/runtime/index.ts](file://src/plugins/runtime/index.ts#L48-L65)
- [src/plugins/runtime/runtime-channel.ts](file://src/plugins/runtime/runtime-channel.ts#L119-L264)
- [src/plugins/runtime/runtime-whatsapp.ts](file://src/plugins/runtime/runtime-whatsapp.ts#L92-L109)

章节来源
- [src/plugins/runtime/index.ts](file://src/plugins/runtime/index.ts#L1-L68)

## 性能考虑
- 动态导入与懒加载：通道域（如 WhatsApp）采用动态导入，减少初始加载开销
- 去抖动与人类延迟：通道域提供入站去抖动与人类延迟配置，有助于降低重复处理与提升交互体验
- 命令分块与表格模式：文本分块与表格模式转换可减少单次消息长度，提高下游处理效率
- 原生依赖提示：通过格式化提示帮助用户快速定位缺失依赖，减少运行时失败重试成本
- 子代理超时与等待：合理设置等待超时与清理策略，避免长时间占用资源

章节来源
- [src/plugins/runtime/runtime-whatsapp.ts](file://src/plugins/runtime/runtime-whatsapp.ts#L67-L90)
- [src/plugins/runtime/runtime-channel.ts](file://src/plugins/runtime/runtime-channel.ts#L192-L201)
- [src/agents/subagent-registry.ts](file://src/agents/subagent-registry.ts#L1146-L1183)

## 故障排查指南
- 子代理方法不可用
  - 现象：在非网关请求上下文中调用子代理方法抛出错误
  - 处理：确保在请求处理期间调用；必要时通过运行时存储在请求上下文中注入运行时
- 命令执行失败
  - 现象：runCommandWithTimeout 抛错
  - 处理：检查命令路径、权限、超时设置；参考测试用例断言错误透传
- 通道发送异常
  - 现象：特定渠道发送失败
  - 处理：确认渠道探测与权限审计结果；检查允许列表与账户绑定；查看对应渠道的发送器实现
- 子代理等待超时
  - 现象：waitForRun 返回超时
  - 处理：延长超时、检查子代理任务是否卡住、查看会话历史与错误信息

章节来源
- [src/plugins/runtime/index.ts](file://src/plugins/runtime/index.ts#L31-L42)
- [src/plugins/runtime/index.test.ts](file://src/plugins/runtime/index.test.ts#L37-L44)
- [src/plugins/runtime/runtime-channel.ts](file://src/plugins/runtime/runtime-channel.ts#L202-L245)

## 结论
PluginRuntime 将插件运行所需的系统、工具、通道、事件、日志、状态与子代理能力整合为统一接口，既保证了易用性，又通过类型契约与测试保障了稳定性。开发者应遵循以下原则：
- 在网关请求上下文中使用子代理能力
- 合理设置超时与清理策略，避免资源泄漏
- 利用动态导入与去抖动机制优化性能
- 通过事件与日志完善可观测性

## 附录

### 类型契约与测试
- 类型契约：createPluginRuntime 返回的对象满足 PluginRuntime 形状
- 行为测试：覆盖系统命令超时错误透传、事件监听器注册、心跳触发等

章节来源
- [src/plugins/runtime/types.contract.test.ts](file://src/plugins/runtime/types.contract.test.ts#L5-L11)
- [src/plugins/runtime/index.test.ts](file://src/plugins/runtime/index.test.ts#L37-L56)

### 运行时存储与上下文注入
- 运行时存储：提供运行时设置、清除、尝试获取与强制获取的工具函数
- 使用建议：在请求上下文初始化时注入运行时，避免在非请求期间误用子代理

章节来源
- [src/plugin-sdk/runtime-store.ts](file://src/plugin-sdk/runtime-store.ts#L1-L26)

### 会话与子代理工具集成
- sessions_spawn 工具：支持以“子代理”或“ACp”运行时创建隔离会话，区分一次性与持久化会话
- 子代理命令动作：支持向指定子代理发送消息、等待结束、查询历史并生成回复

章节来源
- [src/agents/tools/sessions-spawn-tool.ts](file://src/agents/tools/sessions-spawn-tool.ts#L62-L92)
- [src/auto-reply/reply/commands-subagents/action-send.ts](file://src/auto-reply/reply/commands-subagents/action-send.ts#L27-L159)