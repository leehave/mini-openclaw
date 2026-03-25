# Canvas 与 A2UI

<cite>
**本文引用的文件**
- [apps/ios/Sources/Screen/ScreenWebView.swift](file://apps/ios/Sources/Screen/ScreenWebView.swift)
- [apps/ios/Sources/Screen/ScreenController.swift](file://apps/ios/Sources/Screen/ScreenController.swift)
- [apps/ios/Sources/Model/NodeAppModel+Canvas.swift](file://apps/ios/Sources/Model/NodeAppModel+Canvas.swift)
- [apps/ios/Sources/Model/NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasCommands.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasCommands.swift)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UICommands.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UICommands.swift)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIAction.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIAction.swift)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/Resources/CanvasScaffold/scaffold.html](file://apps/shared/OpenClawKit/Sources/OpenClawKit/Resources/CanvasScaffold/scaffold.html)
- [apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js](file://apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js)
- [src/agents/tools/canvas-tool.ts](file://src/agents/tools/canvas-tool.ts)
- [apps/macos/Sources/OpenClaw/DebugSettings.swift](file://apps/macos/Sources/OpenClaw/DebugSettings.swift)
</cite>

## 目录
1. [引言](#引言)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖关系分析](#依赖关系分析)
7. [性能考虑](#性能考虑)
8. [故障排查指南](#故障排查指南)
9. [结论](#结论)
10. [附录](#附录)

## 引言
本文件面向 iOS 平台，系统性阐述 Canvas 渲染与 A2UI（AI-to-User Interface）在 iOS 上的实现与使用。重点覆盖：
- iOS 节点中的 Canvas 渲染机制：WKWebView 集成、JavaScript 执行环境、DOM 操作能力与调试支持。
- A2UI 在 iOS 的实现：界面渲染、事件处理与用户交互响应，以及与原生桥接的消息通道。
- Canvas 命令执行流程：navigate、eval、snapshot 等核心操作在 iOS 端的调用路径与行为。
- 最佳实践：性能优化、内存管理、安全限制与调试技巧。

## 项目结构
iOS Canvas 与 A2UI 的实现主要分布在以下模块：
- iOS 屏幕层：负责承载 WKWebView、导航策略、消息注入与调试状态展示。
- iOS 模型层：负责 Canvas 命令分发、A2UI 主机 URL 解析与就绪探测。
- 共享工具层：提供 Canvas 基础页面、A2UI 运行时脚本与命令定义。
- 代理工具层：提供 Canvas 工具函数，便于上层智能体调用。

```mermaid
graph TB
subgraph "iOS 应用"
NAM["NodeAppModel<br/>命令分发/主机解析"]
SC["ScreenController<br/>导航/脚本执行/快照"]
SWC["ScreenWebViewCoordinator<br/>WKWebView 容器/消息处理器"]
end
subgraph "共享工具"
CMD["CanvasCommands<br/>canvas.* 命令枚举"]
A2CMD["CanvasA2UICommands<br/>canvas.a2ui.* 命令"]
A2ACT["CanvasA2UIAction<br/>动作格式化/序列化"]
SCAF["CanvasScaffold<br/>基础 HTML 页面"]
BOOT["bootstrap.js<br/>A2UI 运行时"]
end
subgraph "外部"
GW["网关/Canvas 主机"]
end
NAM --> SC
SC <-- "WKWebView" --> SWC
SC --> CMD
NAM --> A2CMD
NAM --> A2ACT
SC --> SCAF
SC --> BOOT
SC -. "HTTP(S)/本地文件" .-> GW
```

图表来源
- [apps/ios/Sources/Model/NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L827-L849)
- [apps/ios/Sources/Screen/ScreenController.swift](file://apps/ios/Sources/Screen/ScreenController.swift#L28-L70)
- [apps/ios/Sources/Screen/ScreenWebView.swift](file://apps/ios/Sources/Screen/ScreenWebView.swift#L93-L124)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasCommands.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasCommands.swift#L1-L10)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UICommands.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UICommands.swift#L1-L27)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIAction.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIAction.swift#L69-L81)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/Resources/CanvasScaffold/scaffold.html](file://apps/shared/OpenClawKit/Sources/OpenClawKit/Resources/CanvasScaffold/scaffold.html#L1-L226)
- [apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js](file://apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js#L336-L360)

章节来源
- [apps/ios/Sources/Screen/ScreenWebView.swift](file://apps/ios/Sources/Screen/ScreenWebView.swift#L1-L194)
- [apps/ios/Sources/Screen/ScreenController.swift](file://apps/ios/Sources/Screen/ScreenController.swift#L1-L268)
- [apps/ios/Sources/Model/NodeAppModel+Canvas.swift](file://apps/ios/Sources/Model/NodeAppModel+Canvas.swift#L1-L102)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasCommands.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasCommands.swift#L1-L10)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UICommands.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UICommands.swift#L1-L27)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIAction.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIAction.swift#L1-L105)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/Resources/CanvasScaffold/scaffold.html](file://apps/shared/OpenClawKit/Sources/OpenClawKit/Resources/CanvasScaffold/scaffold.html#L1-L226)
- [apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js](file://apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js#L1-L550)

## 核心组件
- ScreenController：负责 Canvas 导航、脚本执行、截图生成、调试状态注入与滚动行为控制。
- ScreenWebViewCoordinator：封装 WKWebView，配置 WKWebViewConfiguration、安装 A2UI 消息处理器、拦截深链并进行安全校验。
- NodeAppModel（Canvas 扩展）：解析 A2UI/Canvas 主机 URL、自动连接/重连、就绪探测、命令路由（present/hide/navigate/eval/snapshot）。
- CanvasCommands/CanvasA2UICommands：统一的命令枚举与参数模型，确保跨平台一致性。
- CanvasA2UIAction：将用户动作转换为原生可识别的消息格式，并生成 JS 状态回传代码。
- CanvasScaffold：iOS 内置的基础 Canvas 页面，用于默认占位与调试。
- bootstrap.js：A2UI 运行时，负责消息处理、界面渲染、动作转发与状态提示。

章节来源
- [apps/ios/Sources/Screen/ScreenController.swift](file://apps/ios/Sources/Screen/ScreenController.swift#L28-L127)
- [apps/ios/Sources/Screen/ScreenWebView.swift](file://apps/ios/Sources/Screen/ScreenWebView.swift#L93-L124)
- [apps/ios/Sources/Model/NodeAppModel+Canvas.swift](file://apps/ios/Sources/Model/NodeAppModel+Canvas.swift#L12-L100)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasCommands.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasCommands.swift#L1-L10)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UICommands.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UICommands.swift#L1-L27)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIAction.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIAction.swift#L69-L103)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/Resources/CanvasScaffold/scaffold.html](file://apps/shared/OpenClawKit/Sources/OpenClawKit/Resources/CanvasScaffold/scaffold.html#L1-L226)
- [apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js](file://apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js#L336-L360)

## 架构总览
iOS Canvas 与 A2UI 的端到端交互如下：

```mermaid
sequenceDiagram
participant Agent as "智能体/工具层"
participant NAM as "NodeAppModel"
participant SC as "ScreenController"
participant WK as "WKWebView"
participant Boot as "bootstrap.js"
participant GW as "Canvas/A2UI 主机"
Agent->>NAM : 调用 canvas.present/navigate/eval/snapshot
NAM->>SC : 分派命令并设置 URL/脚本/参数
SC->>WK : 加载本地 scaffold 或远端 URL
WK->>Boot : 注入并执行 A2UI 运行时
Boot-->>WK : 渲染 A2UI 表面/组件
WK-->>NAM : 触发 A2UI 动作webkit.messageHandlers
NAM->>GW : 通过网关发送动作上下文
GW-->>Boot : 推送消息流JSONL/数组
Boot->>WK : 更新表面/状态/提示
SC->>WK : 可选执行 evalJS/生成快照
```

图表来源
- [apps/ios/Sources/Model/NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L827-L849)
- [apps/ios/Sources/Screen/ScreenController.swift](file://apps/ios/Sources/Screen/ScreenController.swift#L28-L70)
- [apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js](file://apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js#L336-L360)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIAction.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIAction.swift#L69-L81)

## 详细组件分析

### iOS Canvas 渲染与 WKWebView 集成
- WKWebView 配置：非持久化数据存储、禁用透明背景、设置滚动行为、禁用指示器自动调整等，确保 Canvas 在 iOS 上稳定运行。
- 深链拦截：仅允许 openclaw:// 深链被拦截并交由控制器处理，避免误加载。
- A2UI 消息处理器：注册特定消息名，接收来自页面的动作并进行来源校验（本地文件或内网 URL）后回调给控制器。

```mermaid
classDiagram
class ScreenWebViewCoordinator {
-managedWebView : WKWebView
-containerView : UIView
+makeContainerView() UIView
+updateController(controller)
+teardown()
-installA2UIHandlers()
-removeA2UIHandlers()
}
class ScreenNavigationDelegate {
+decidePolicyFor(navigationAction)
+didFinish(...)
+didFail(...)
}
class CanvasA2UIActionMessageHandler {
+userContentController(controller,message)
}
ScreenWebViewCoordinator --> ScreenNavigationDelegate : "设置导航委托"
ScreenWebViewCoordinator --> CanvasA2UIActionMessageHandler : "添加消息处理器"
```

图表来源
- [apps/ios/Sources/Screen/ScreenWebView.swift](file://apps/ios/Sources/Screen/ScreenWebView.swift#L26-L124)
- [apps/ios/Sources/Screen/ScreenWebView.swift](file://apps/ios/Sources/Screen/ScreenWebView.swift#L128-L169)
- [apps/ios/Sources/Screen/ScreenWebView.swift](file://apps/ios/Sources/Screen/ScreenWebView.swift#L171-L194)

章节来源
- [apps/ios/Sources/Screen/ScreenWebView.swift](file://apps/ios/Sources/Screen/ScreenWebView.swift#L93-L124)
- [apps/ios/Sources/Screen/ScreenWebView.swift](file://apps/ios/Sources/Screen/ScreenWebView.swift#L128-L169)
- [apps/ios/Sources/Screen/ScreenWebView.swift](file://apps/ios/Sources/Screen/ScreenWebView.swift#L171-L194)

### A2UI 系统在 iOS 的实现
- 运行时入口：bootstrap.js 定义 openclaw-a2ui-host 组件，负责解析消息、构建表面、渲染组件、处理动作并回传状态。
- 动作转发：捕获 a2uiaction 事件，构造 userAction 对象，通过 webkit.messageHandlers 或 window.openclawCanvasA2UIAction 发送到原生侧。
- 原生桥接：CanvasA2UIAction 提供动作名称提取、标签值规范化、JSON 压缩与 JS 状态回传片段生成。
- 会话与组件上下文：格式化消息包含会话键、表面 ID、组件 ID、主机与实例信息及上下文 JSON。

```mermaid
sequenceDiagram
participant Page as "A2UI 页面"
participant Boot as "bootstrap.js"
participant Msg as "CanvasA2UIActionMessageHandler"
participant Act as "CanvasA2UIAction"
participant GW as "网关"
Page->>Boot : 触发 a2uiaction 事件
Boot->>Act : 解析动作/上下文/来源组件
Act-->>Boot : 生成 userAction 对象
Boot->>Msg : postMessage 到原生
Msg->>GW : 透传动作上下文
GW-->>Boot : 回传动作状态
Boot-->>Page : 触发 openclaw : a2ui-action-status
```

图表来源
- [apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js](file://apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js#L393-L482)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIAction.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIAction.swift#L69-L103)
- [apps/ios/Sources/Screen/ScreenWebView.swift](file://apps/ios/Sources/Screen/ScreenWebView.swift#L171-L194)

章节来源
- [apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js](file://apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js#L336-L360)
- [apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js](file://apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js#L393-L482)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIAction.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIAction.swift#L40-L81)
- [apps/ios/Sources/Screen/ScreenWebView.swift](file://apps/ios/Sources/Screen/ScreenWebView.swift#L171-L194)

### Canvas 命令执行流程（navigate/eval/snapshot）
- present/hide：根据参数决定加载内置 scaffold 或指定 URL；隐藏时回到默认 Canvas。
- navigate：对 loopback URL 进行安全过滤，防止从远程网关加载本地回环地址；否则按 URL 加载。
- eval：通过 ScreenController 的脚本执行接口，返回字符串结果；用于调试与诊断。
- snapshot：基于 WKWebView 截图配置生成 PNG/JPEG Base64 图像数据，支持最大宽度与质量参数。

```mermaid
flowchart TD
Start(["进入命令处理"]) --> Parse["解析命令与参数"]
Parse --> Cmd{"命令类型？"}
Cmd --> |present/hide| PH["present/hide 处理"]
Cmd --> |navigate| NAV["navigate 处理<br/>URL 安全校验"]
Cmd --> |eval| EVAL["evalJS 执行"]
Cmd --> |snapshot| SNAP["snapshot 截图"]
PH --> End(["完成"])
NAV --> End
EVAL --> End
SNAP --> End
```

图表来源
- [apps/ios/Sources/Model/NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L827-L849)
- [apps/ios/Sources/Screen/ScreenController.swift](file://apps/ios/Sources/Screen/ScreenController.swift#L28-L70)
- [apps/ios/Sources/Screen/ScreenController.swift](file://apps/ios/Sources/Screen/ScreenController.swift#L120-L127)
- [apps/ios/Sources/Screen/ScreenController.swift](file://apps/ios/Sources/Screen/ScreenController.swift#L129-L160)

章节来源
- [apps/ios/Sources/Model/NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L827-L849)
- [apps/ios/Sources/Screen/ScreenController.swift](file://apps/ios/Sources/Screen/ScreenController.swift#L28-L70)
- [apps/ios/Sources/Screen/ScreenController.swift](file://apps/ios/Sources/Screen/ScreenController.swift#L120-L127)
- [apps/ios/Sources/Screen/ScreenController.swift](file://apps/ios/Sources/Screen/ScreenController.swift#L129-L160)

### A2UI 主机解析与就绪探测
- 主机 URL 解析：从网关能力中获取 Canvas/A2UI 主机地址，剔除回环地址，追加路径与平台查询参数。
- 自动连接：若主机可用则导航至 A2UI URL；否则回退到默认 Canvas。
- 就绪探测：通过 eval 检测全局 openclawA2UI 是否可用，带超时与重试逻辑。

```mermaid
sequenceDiagram
participant NAM as "NodeAppModel"
participant SC as "ScreenController"
participant GW as "网关"
NAM->>GW : 查询当前 Canvas 主机能力
GW-->>NAM : 返回主机 URL
NAM->>SC : 导航至 A2UI URL
SC->>SC : waitForA2UIReady()
SC-->>NAM : 就绪/不可用
```

图表来源
- [apps/ios/Sources/Model/NodeAppModel+Canvas.swift](file://apps/ios/Sources/Model/NodeAppModel+Canvas.swift#L12-L100)
- [apps/ios/Sources/Screen/ScreenController.swift](file://apps/ios/Sources/Screen/ScreenController.swift#L97-L118)

章节来源
- [apps/ios/Sources/Model/NodeAppModel+Canvas.swift](file://apps/ios/Sources/Model/NodeAppModel+Canvas.swift#L12-L100)
- [apps/ios/Sources/Screen/ScreenController.swift](file://apps/ios/Sources/Screen/ScreenController.swift#L97-L118)

## 依赖关系分析
- iOS 屏幕层依赖共享资源（CanvasScaffold）与运行时脚本（bootstrap.js），并通过 WKWebView 承载。
- NodeAppModel 作为协调者，依赖网关会话能力与命令枚举，向下委派给 ScreenController。
- A2UI 侧通过 CanvasA2UIAction 统一动作格式，保证跨平台一致性。

```mermaid
graph LR
NAM["NodeAppModel"] --> SC["ScreenController"]
SC --> WK["WKWebView"]
SC --> SCAF["CanvasScaffold"]
SC --> BOOT["bootstrap.js"]
NAM --> CMD["CanvasCommands"]
NAM --> A2CMD["CanvasA2UICommands"]
NAM --> A2ACT["CanvasA2UIAction"]
```

图表来源
- [apps/ios/Sources/Model/NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L827-L849)
- [apps/ios/Sources/Screen/ScreenController.swift](file://apps/ios/Sources/Screen/ScreenController.swift#L28-L70)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasCommands.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasCommands.swift#L1-L10)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UICommands.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UICommands.swift#L1-L27)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIAction.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIAction.swift#L69-L81)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/Resources/CanvasScaffold/scaffold.html](file://apps/shared/OpenClawKit/Sources/OpenClawKit/Resources/CanvasScaffold/scaffold.html#L1-L226)
- [apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js](file://apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js#L336-L360)

章节来源
- [apps/ios/Sources/Model/NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L827-L849)
- [apps/ios/Sources/Screen/ScreenController.swift](file://apps/ios/Sources/Screen/ScreenController.swift#L28-L70)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasCommands.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasCommands.swift#L1-L10)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UICommands.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UICommands.swift#L1-L27)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIAction.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasA2UIAction.swift#L69-L81)
- [apps/shared/OpenClawKit/Sources/OpenClawKit/Resources/CanvasScaffold/scaffold.html](file://apps/shared/OpenClawKit/Sources/OpenClawKit/Resources/CanvasScaffold/scaffold.html#L1-L226)
- [apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js](file://apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js#L336-L360)

## 性能考虑
- WKWebView 配置
  - 使用非持久化数据存储以减少磁盘占用与缓存干扰。
  - 禁用透明背景与滚动指示器自动调整，降低绘制开销。
- 导航与滚动
  - 默认 Canvas 时禁用滚动以保留原始触摸事件；外部页面启用滚动与回弹。
- 截图与评估
  - 截图前可设置最大宽度，避免过大的图像数据导致内存压力。
  - evalJS 仅返回字符串结果，避免大对象序列化带来的额外成本。
- A2UI 渲染
  - bootstrap.js 中的状态与 Toast 采用轻量级 DOM 更新，尽量减少重排与重绘。

章节来源
- [apps/ios/Sources/Screen/ScreenWebView.swift](file://apps/ios/Sources/Screen/ScreenWebView.swift#L93-L124)
- [apps/ios/Sources/Screen/ScreenController.swift](file://apps/ios/Sources/Screen/ScreenController.swift#L228-L236)
- [apps/ios/Sources/Screen/ScreenController.swift](file://apps/ios/Sources/Screen/ScreenController.swift#L129-L160)
- [apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js](file://apps/shared/OpenClawKit/Tools/CanvasA2UI/bootstrap.js#L510-L544)

## 故障排查指南
- 调试状态注入
  - 通过 ScreenController 的调试状态接口向页面注入标题与副标题，便于观察 Canvas 就绪状态。
- 诊断面板（macOS）
  - macOS 端 DebugSettings 提供 Canvas 状态、eval 结果与快照路径显示，支持定位问题。
- 常见问题
  - A2UI 未就绪：检查主机 URL 是否可达、是否触发就绪探测、是否正确安装消息处理器。
  - 深链拦截：确认 openclaw:// 是否被正确拦截并回调到控制器。
  - 安全限制：仅允许本地文件或内网 URL 的 A2UI 动作，避免跨域风险。
  - 截图失败：确认 WKWebView 可用、截图配置合理、编码成功。

章节来源
- [apps/ios/Sources/Screen/ScreenController.swift](file://apps/ios/Sources/Screen/ScreenController.swift#L88-L95)
- [apps/macos/Sources/OpenClaw/DebugSettings.swift](file://apps/macos/Sources/OpenClaw/DebugSettings.swift#L597-L627)
- [apps/ios/Sources/Screen/ScreenWebView.swift](file://apps/ios/Sources/Screen/ScreenWebView.swift#L128-L169)
- [apps/ios/Sources/Screen/ScreenWebView.swift](file://apps/ios/Sources/Screen/ScreenWebView.swift#L171-L194)

## 结论
iOS Canvas 与 A2UI 通过 WKWebView 与共享运行时脚本实现了稳定的界面渲染与交互响应。NodeAppModel 负责命令分发与主机解析，ScreenController 提供导航、脚本执行与截图能力，bootstrap.js 与 CanvasA2UIAction 协同完成消息处理与动作转发。遵循本文的最佳实践与调试建议，可在保证安全与性能的前提下高效开发与维护 Canvas/A2UI 场景。

## 附录
- 命令参考（iOS）
  - canvas.present：打开 Canvas，支持 URL 参数；无 URL 时加载内置 scaffold。
  - canvas.hide：隐藏 Canvas，回到默认占位。
  - canvas.navigate：导航到指定 URL，内置回环地址安全过滤。
  - canvas.eval：执行 JavaScript 并返回字符串结果。
  - canvas.snapshot：生成 PNG/JPEG Base64 图像，支持最大宽度与质量。
- 上层工具调用参考（TypeScript）
  - present/navigate 支持 target 作为别名复用字段。
  - eval 返回结果文本，snapshot 支持输出格式与尺寸控制。

章节来源
- [apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasCommands.swift](file://apps/shared/OpenClawKit/Sources/OpenClawKit/CanvasCommands.swift#L1-L10)
- [src/agents/tools/canvas-tool.ts](file://src/agents/tools/canvas-tool.ts#L135-L167)