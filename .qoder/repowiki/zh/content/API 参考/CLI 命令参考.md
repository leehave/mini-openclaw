# CLI 命令参考

<cite>
**本文引用的文件**
- [src/cli/run-main.ts](file://src/cli/run-main.ts)
- [src/cli/program.ts](file://src/cli/program.ts)
- [src/cli/program/help.ts](file://src/cli/program/help.ts)
- [src/cli/argv.ts](file://src/cli/argv.ts)
- [src/cli/command-options.ts](file://src/cli/command-options.ts)
- [src/cli/models-cli.ts](file://src/cli/models-cli.ts)
- [src/cli/gateway-cli/register.ts](file://src/cli/gateway-cli/register.ts)
- [src/cli/nodes-cli/register.ts](file://src/cli/nodes-cli/register.ts)
- [src/cli/config-cli.ts](file://src/cli/config-cli.ts)
- [src/cli/system-cli.ts](file://src/cli/system-cli.ts)
</cite>

## 目录
1. [简介](#简介)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖关系分析](#依赖关系分析)
7. [性能与可用性考量](#性能与可用性考量)
8. [故障排除指南](#故障排除指南)
9. [结论](#结论)
10. [附录](#附录)

## 简介
本参考文档面向使用 OpenClaw CLI 的工程师与运维人员，系统梳理所有命令行工具的完整命令语法、选项参数、使用示例与最佳实践。内容覆盖安装配置、网关管理、节点控制、会话与系统维护、环境变量与日志级别设置，并提供命令组合、管道操作与批处理脚本建议，以及常见工作流与自动化脚本思路。

## 项目结构
OpenClaw CLI 采用模块化设计：入口负责参数解析与路由；程序层负责帮助文本、版本输出与主题渲染；各功能子命令通过注册器集中挂载到主程序。核心流程为“解析参数 → 路由到内置或插件命令 → 执行动作”。

```mermaid
graph TB
A["运行入口<br/>run-main.ts"] --> B["构建程序<br/>program.ts"]
B --> C["帮助与版本<br/>program/help.ts"]
B --> D["命令注册器<br/>gateway/nodes/config/system 模块"]
A --> E["参数解析与路由<br/>argv.ts"]
D --> F["命令实现示例<br/>models-cli.ts / gateway-cli/register.ts"]
```

图表来源
- [src/cli/run-main.ts](file://src/cli/run-main.ts#L65-L138)
- [src/cli/program.ts](file://src/cli/program.ts#L1-L3)
- [src/cli/program/help.ts](file://src/cli/program/help.ts#L47-L140)
- [src/cli/argv.ts](file://src/cli/argv.ts#L145-L184)
- [src/cli/models-cli.ts](file://src/cli/models-cli.ts#L37-L289)
- [src/cli/gateway-cli/register.ts](file://src/cli/gateway-cli/register.ts#L89-L280)

章节来源
- [src/cli/run-main.ts](file://src/cli/run-main.ts#L65-L138)
- [src/cli/program/help.ts](file://src/cli/program/help.ts#L47-L140)
- [src/cli/argv.ts](file://src/cli/argv.ts#L145-L184)

## 核心组件
- 运行入口与路由
  - 负责加载 .env、规范化环境、确保 CLI 在 PATH 中、断言运行时版本、捕获未处理异常、延迟注册插件命令、解析并执行命令。
- 程序与帮助系统
  - 配置全局选项（开发模式、配置文件名、日志级别）、定制帮助输出格式、注入横幅与示例、支持 --version 与 -v 别名。
- 参数解析
  - 提供帮助/版本检测、根级选项识别、命令路径提取、位置参数解析、状态迁移策略判断等。
- 命令选项继承
  - 支持从父命令继承非默认值的选项，避免重复传参。

章节来源
- [src/cli/run-main.ts](file://src/cli/run-main.ts#L65-L138)
- [src/cli/program/help.ts](file://src/cli/program/help.ts#L47-L140)
- [src/cli/argv.ts](file://src/cli/argv.ts#L12-L184)
- [src/cli/command-options.ts](file://src/cli/command-options.ts#L20-L44)

## 架构总览
下图展示 CLI 主流程：从进程参数到命令执行，再到结果输出与错误处理。

```mermaid
sequenceDiagram
participant Proc as "进程"
participant Run as "run-main.ts"
participant Help as "program/help.ts"
participant Argv as "argv.ts"
participant Reg as "命令注册器"
participant Cmd as "具体命令"
Proc->>Run : 启动并传入 argv
Run->>Argv : 解析根选项/帮助/版本
Run->>Help : 配置帮助与版本输出
Run->>Reg : 注册内置/插件命令
Reg-->>Run : 返回已注册程序
Run->>Cmd : 解析并执行命令
Cmd-->>Proc : 输出结果或错误码
```

图表来源
- [src/cli/run-main.ts](file://src/cli/run-main.ts#L65-L138)
- [src/cli/program/help.ts](file://src/cli/program/help.ts#L47-L140)
- [src/cli/argv.ts](file://src/cli/argv.ts#L12-L184)

## 详细组件分析

### 全局选项与帮助
- 全局选项
  - 开发模式：隔离状态目录与端口，便于本地调试。
  - 配置文件名：指定配置文件路径。
  - 日志级别：覆盖全局日志级别（文件与控制台）。
  - 关闭颜色：禁用 ANSI 彩色输出。
  - 帮助与版本：统一的帮助与版本标志。
- 帮助输出
  - 自定义排序、标题样式、在根帮助后追加示例与文档链接。
  - 版本输出支持 --version 与 -v 别名，打印版本与提交哈希。

章节来源
- [src/cli/program/help.ts](file://src/cli/program/help.ts#L47-L140)

### 参数解析与命令路径
- 帮助/版本检测：识别 -h/--help 与 -V/--version 及 -v 别名。
- 命令路径提取：支持最多深度为 N 的命令路径，跳过根级选项。
- 位置参数解析：按布尔/带值选项集合消费，返回剩余位置参数。
- 状态迁移策略：对健康、状态、会话、配置查询等命令跳过状态迁移以提升响应速度。

章节来源
- [src/cli/argv.ts](file://src/cli/argv.ts#L12-L184)
- [src/cli/argv.ts](file://src/cli/argv.ts#L227-L274)
- [src/cli/argv.ts](file://src/cli/argv.ts#L303-L329)

### 模型管理（models）
- 子命令
  - list：列出模型（可筛选本地/提供商/全部），支持 JSON/plain 输出。
  - status：显示配置状态，支持检查过期、探活、并发探活、代理探活超时与并发度。
  - set / set-image：设置默认模型与图像模型。
  - aliases：别名管理（list/add/remove）。
  - fallbacks / image-fallbacks：回退模型管理（list/add/remove/clear）。
  - scan：扫描免费模型候选，支持最小参数规模、最大年龄、并发与超时、是否直接设为默认等。
  - auth：认证配置（add/login/setup-token/paste-token/login-github-copilot）。
  - auth.order：按 Agent 管理认证顺序（get/set/clear）。
- 全局选项
  - --status-json / --status-plain：状态输出别名。
  - --agent：覆盖 Agent 目录。

章节来源
- [src/cli/models-cli.ts](file://src/cli/models-cli.ts#L37-L289)
- [src/cli/models-cli.ts](file://src/cli/models-cli.ts#L291-L443)

### 网关管理（gateway）
- 子命令
  - run：前台运行网关。
  - status：服务状态与可达性探测。
  - call：调用任意网关 RPC 方法（如 health/status/system-presence/cron.*），支持 JSON 参数。
  - usage-cost：按天数统计消耗与 token 使用量。
  - health：获取网关健康状态与通道摘要。
  - probe：综合探测（本地/远程隧道），支持显式 URL、SSH 隧道与凭据透传。
  - discover：通过 Bonjour 发现本地与广域网关信标，支持去重与排序。
- 通用 RPC 选项
  - 支持从父命令继承 token/password，避免重复传参。

章节来源
- [src/cli/gateway-cli/register.ts](file://src/cli/gateway-cli/register.ts#L89-L280)

### 节点管理（nodes）
- 子命令分组
  - status：节点状态概览。
  - pairing：配对请求管理。
  - invoke：在节点上执行命令或脚本。
  - notify / push：通知与推送。
  - canvas / camera / screen / location：媒体与定位相关能力。
- 示例
  - 查看状态、查看待处理配对、在节点上执行命令、拍照等。

章节来源
- [src/cli/nodes-cli/register.ts](file://src/cli/nodes-cli/register.ts#L15-L39)

### 配置管理（config）
- 子命令
  - get：按点号或方括号路径读取配置值，支持 JSON 输出。
  - set：按路径设置值（JSON5 或原始字符串），严格模式下仅接受 JSON5；自动补全 Ollama 提供商配置。
  - unset：按路径删除键值，写回配置文件。
  - file：打印当前生效配置文件路径。
  - validate：离线校验配置有效性，支持 JSON 输出。
  - 无子命令：进入设置向导，可选择部分章节。
- 路径语法
  - 支持 . 与 [] 混合路径，转义反斜杠，数组索引必须为数字。
- 安全与合规
  - 读取时对敏感值进行脱敏输出；写入前基于解析后的配置快照进行变更，避免运行时默认值污染最终文件。

章节来源
- [src/cli/config-cli.ts](file://src/cli/config-cli.ts#L395-L476)
- [src/cli/config-cli.ts](file://src/cli/config-cli.ts#L279-L331)
- [src/cli/config-cli.ts](file://src/cli/config-cli.ts#L344-L393)

### 系统工具（system）
- 子命令
  - event：入队系统事件并可选触发心跳。
  - heartbeat：心跳控制（last/enable/disable）。
  - presence：列出系统在线条目。
- 通用 RPC 选项
  - 支持从父命令继承 token/password。

章节来源
- [src/cli/system-cli.ts](file://src/cli/system-cli.ts#L41-L132)

## 依赖关系分析
- 入口依赖
  - 运行入口依赖参数解析、配置加载、路径检查、运行时断言与未处理异常处理器。
- 帮助系统依赖
  - 版本解析、主题与链接格式化、横幅生成、示例注入。
- 命令注册
  - 内置命令与插件命令在解析阶段延迟注册，避免不必要的初始化开销。
- 选项继承
  - 子命令可从父命令继承非默认值选项，降低重复传参成本。

```mermaid
graph LR
RM["run-main.ts"] --> ARG["argv.ts"]
RM --> PRG["program.ts"]
PRG --> HLP["program/help.ts"]
PRG --> REG["命令注册器"]
REG --> MOD["models-cli.ts"]
REG --> GW["gateway-cli/register.ts"]
REG --> ND["nodes-cli/register.ts"]
REG --> CFG["config-cli.ts"]
REG --> SYS["system-cli.ts"]
```

图表来源
- [src/cli/run-main.ts](file://src/cli/run-main.ts#L65-L138)
- [src/cli/program.ts](file://src/cli/program.ts#L1-L3)
- [src/cli/program/help.ts](file://src/cli/program/help.ts#L47-L140)
- [src/cli/models-cli.ts](file://src/cli/models-cli.ts#L37-L289)
- [src/cli/gateway-cli/register.ts](file://src/cli/gateway-cli/register.ts#L89-L280)
- [src/cli/nodes-cli/register.ts](file://src/cli/nodes-cli/register.ts#L15-L39)
- [src/cli/config-cli.ts](file://src/cli/config-cli.ts#L395-L476)
- [src/cli/system-cli.ts](file://src/cli/system-cli.ts#L41-L132)

章节来源
- [src/cli/run-main.ts](file://src/cli/run-main.ts#L65-L138)
- [src/cli/program/help.ts](file://src/cli/program/help.ts#L47-L140)

## 性能与可用性考量
- 延迟注册
  - 对于非内置主命令，仅在确认需要时注册插件命令，减少启动时间。
- 状态迁移优化
  - 对健康、状态、会话、配置查询等命令跳过状态迁移，缩短响应时间。
- 并发与超时
  - 探测类命令支持并发度与超时配置，避免阻塞。
- 日志级别
  - 全局日志级别可覆盖文件与控制台输出，便于问题定位与生产降噪。

章节来源
- [src/cli/run-main.ts](file://src/cli/run-main.ts#L31-L63)
- [src/cli/gateway-cli/register.ts](file://src/cli/gateway-cli/register.ts#L143-L161)

## 故障排除指南
- 版本与帮助
  - 使用 --version 或 -v 快速确认版本与提交哈希；使用 --help 或 -h 获取帮助。
- 网关连通性
  - 使用 gateway probe 综合探测本地与远程网关；必要时指定 --url 或 --ssh；可透传 token/password。
- 配置校验
  - 使用 config validate 离线校验配置；若无效，根据提示修复或运行 doctor。
- 模型认证
  - 使用 models auth.login / setup-token / paste-token 等子命令完成认证；必要时使用 auth.order 为特定 Agent 锁定认证顺序。
- 日志级别
  - 使用 --log-level 调整全局日志级别；在 CI 或生产中建议使用更严格的级别。

章节来源
- [src/cli/program/help.ts](file://src/cli/program/help.ts#L108-L118)
- [src/cli/gateway-cli/register.ts](file://src/cli/gateway-cli/register.ts#L192-L208)
- [src/cli/config-cli.ts](file://src/cli/config-cli.ts#L344-L393)
- [src/cli/models-cli.ts](file://src/cli/models-cli.ts#L291-L443)

## 结论
OpenClaw CLI 通过清晰的模块化架构与完善的帮助系统，提供了从安装配置到网关管理、节点控制、系统维护的全链路命令集。结合本文档的语法、选项与示例，用户可以快速掌握常用工作流，并将其融入自动化脚本与批处理任务中。

## 附录

### 常用命令速查
- 全局
  - openclaw --help / --version
  - openclaw --dev / --profile <name> / --log-level <level>
- 模型
  - openclaw models list [--all|--local|--provider|--json|--plain]
  - openclaw models status [--json|--plain|--check|--probe|--probe-provider|--probe-profile|--probe-timeout|--probe-concurrency|--probe-max-tokens]
  - openclaw models set <model>
  - openclaw models set-image <model>
  - openclaw models aliases list|add|remove
  - openclaw models fallbacks list|add|remove|clear
  - openclaw models image-fallbacks list|add|remove|clear
  - openclaw models scan [--min-params|--max-age-days|--provider|--max-candidates|--timeout|--concurrency|--no-probe|--yes|--no-input|--set-default|--set-image]
  - openclaw models auth add|login|setup-token|paste-token|login-github-copilot
  - openclaw models auth order get|set|clear
- 网关
  - openclaw gateway run
  - openclaw gateway status
  - openclaw gateway call <method> [--params]
  - openclaw gateway usage-cost [--days]
  - openclaw gateway health
  - openclaw gateway probe [--url|--ssh|--ssh-identity|--ssh-auto|--token|--password|--timeout|--json]
  - openclaw gateway discover [--timeout|--json]
- 节点
  - openclaw nodes status
  - openclaw nodes pairing pending
  - openclaw nodes run --node <id> --raw "<命令>"
  - openclaw nodes camera snap --node <id>
- 配置
  - openclaw config get <path> [--json]
  - openclaw config set <path> <value> [--strict-json|--json]
  - openclaw config unset <path>
  - openclaw config file
  - openclaw config validate [--json]
  - openclaw config （进入设置向导）
- 系统
  - openclaw system event --text "<text>" [--mode now|next-heartbeat|--json]
  - openclaw system heartbeat last|enable|disable [--json]
  - openclaw system presence [--json]

### 环境变量与配置文件
- 环境变量
  - 支持通过 OPENCLAW_STATE_DIR、OPENCLAW_CONFIG_PATH 等环境变量影响状态与配置路径；可通过 --dev 或 --profile <name> 隔离不同环境。
- 配置文件
  - 默认路径由配置模块解析；可通过 config file 查看当前生效路径；config validate 可离线校验。

章节来源
- [src/cli/program/help.ts](file://src/cli/program/help.ts#L52-L64)
- [src/cli/config-cli.ts](file://src/cli/config-cli.ts#L333-L342)
- [src/cli/config-cli.ts](file://src/cli/config-cli.ts#L344-L393)