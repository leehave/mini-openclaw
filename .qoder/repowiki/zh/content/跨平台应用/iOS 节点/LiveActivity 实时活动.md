# LiveActivity 实时活动

<cite>
**本文引用的文件**
- [LiveActivityManager.swift](file://apps/ios/Sources/LiveActivity/LiveActivityManager.swift)
- [OpenClawActivityAttributes.swift](file://apps/ios/Sources/LiveActivity/OpenClawActivityAttributes.swift)
- [OpenClawLiveActivity.swift](file://apps/ios/ActivityWidget/OpenClawLiveActivity.swift)
- [OpenClawActivityWidgetBundle.swift](file://apps/ios/ActivityWidget/OpenClawActivityWidgetBundle.swift)
- [NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift)
- [Info.plist（iOS 应用）](file://apps/ios/Sources/Info.plist)
- [Info.plist（Activity 小组件）](file://apps/ios/ActivityWidget/Info.plist)
- [WorkActivityStore.swift](file://apps/macos/Sources/OpenClaw/WorkActivityStore.swift)
</cite>

## 目录
1. [简介](#简介)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [组件详解](#组件详解)
6. [依赖关系分析](#依赖关系分析)
7. [性能与后台策略](#性能与后台策略)
8. [故障排除指南](#故障排除指南)
9. [结论](#结论)
10. [附录：开发指南与最佳实践](#附录开发指南与最佳实践)

## 简介
本文件面向 iOS 平台的 LiveActivity 实时活动系统，围绕“创建、更新与生命周期管理”展开，覆盖活动属性定义、状态同步机制、用户交互处理、权限申请、后台更新策略与系统集成方案，并提供模板设计、数据刷新与用户体验优化建议。同时给出 macOS 工作活动存储作为对比参考，帮助理解跨平台活动状态建模。

## 项目结构
LiveActivity 相关代码主要位于 iOS 应用与 Activity 小组件扩展中，核心由以下模块组成：
- 活动属性与状态模型：定义活动的属性键与内容状态，确保应用与小组件共享一致的数据契约。
- 活动管理器：负责启动、更新与清理活动，维护当前活动实例与去重逻辑。
- 小组件视图：在锁屏与动态岛屿展示活动状态，提供简洁的状态指示与时间显示。
- 应用层编排：在连接状态变化时驱动活动状态更新，保证 UI 与活动状态一致。
- 配置清单：声明支持 LiveActivities 能力与后台模式，为活动运行提供系统级许可。

```mermaid
graph TB
subgraph "iOS 应用"
NAM["NodeAppModel<br/>连接状态编排"]
LAM["LiveActivityManager<br/>活动生命周期管理"]
end
subgraph "LiveActivity 扩展"
ATTR["OpenClawActivityAttributes<br/>属性+状态模型"]
WIDGET["OpenClawLiveActivity<br/>锁屏/动态岛屿视图"]
WBUNDLE["OpenClawActivityWidgetBundle<br/>小组件入口"]
end
subgraph "系统与配置"
SYS["iOS 系统 ActivityKit"]
INFO_APP["Info.plist(iOS 应用)<br/>NSSupportsLiveActivities"]
INFO_WDG["Info.plist(Activity 小组件)<br/>NSSupportsLiveActivities"]
end
NAM --> LAM
LAM --> ATTR
WIDGET --> ATTR
WBUNDLE --> WIDGET
LAM --> SYS
WIDGET --> SYS
INFO_APP --> SYS
INFO_WDG --> SYS
```

图表来源
- [LiveActivityManager.swift](file://apps/ios/Sources/LiveActivity/LiveActivityManager.swift#L1-L125)
- [OpenClawActivityAttributes.swift](file://apps/ios/Sources/LiveActivity/OpenClawActivityAttributes.swift#L1-L45)
- [OpenClawLiveActivity.swift](file://apps/ios/ActivityWidget/OpenClawLiveActivity.swift#L1-L85)
- [OpenClawActivityWidgetBundle.swift](file://apps/ios/ActivityWidget/OpenClawActivityWidgetBundle.swift#L1-L10)
- [Info.plist（iOS 应用）](file://apps/ios/Sources/Info.plist#L67-L68)
- [Info.plist（Activity 小组件）](file://apps/ios/ActivityWidget/Info.plist#L28-L29)

章节来源
- [LiveActivityManager.swift](file://apps/ios/Sources/LiveActivity/LiveActivityManager.swift#L1-L125)
- [OpenClawActivityAttributes.swift](file://apps/ios/Sources/LiveActivity/OpenClawActivityAttributes.swift#L1-L45)
- [OpenClawLiveActivity.swift](file://apps/ios/ActivityWidget/OpenClawLiveActivity.swift#L1-L85)
- [OpenClawActivityWidgetBundle.swift](file://apps/ios/ActivityWidget/OpenClawActivityWidgetBundle.swift#L1-L10)
- [Info.plist（iOS 应用）](file://apps/ios/Sources/Info.plist#L67-L68)
- [Info.plist（Activity 小组件）](file://apps/ios/ActivityWidget/Info.plist#L28-L29)

## 核心组件
- 活动属性与状态模型
  - 定义活动属性键（如代理名、会话键），以及内容状态字段（文本、是否空闲/断开/连接中、开始时间等），用于在应用与小组件之间传递一致的状态。
- 活动管理器
  - 单例管理当前活动实例，负责启动、更新与清理；具备去重能力，保留最“新”的活动并结束其他重复实例；提供连接中/空闲/断开三种状态的快速切换。
- 小组件视图
  - 锁屏视图与动态岛屿视图根据状态渲染不同元素（指示圆点颜色、文本、尾部图标/计时器），并在断开/连接中/空闲状态下采用不同的视觉反馈。
- 应用层编排
  - 在连接建立、断开、重连等关键节点调用活动管理器更新状态，确保活动与应用实际状态保持一致。
- 配置与权限
  - 应用与小组件 Info.plist 均声明支持 LiveActivities；应用 Info.plist 还声明了后台模式，为活动在后台维持与更新提供基础条件。

章节来源
- [OpenClawActivityAttributes.swift](file://apps/ios/Sources/LiveActivity/OpenClawActivityAttributes.swift#L1-L45)
- [LiveActivityManager.swift](file://apps/ios/Sources/LiveActivity/LiveActivityManager.swift#L1-L125)
- [OpenClawLiveActivity.swift](file://apps/ios/ActivityWidget/OpenClawLiveActivity.swift#L1-L85)
- [NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L1700-L1903)
- [Info.plist（iOS 应用）](file://apps/ios/Sources/Info.plist#L67-L68)
- [Info.plist（Activity 小组件）](file://apps/ios/ActivityWidget/Info.plist#L28-L29)

## 架构总览
下图展示了从应用层到系统与小组件的整体流程：应用在连接状态变化时通过活动管理器更新活动内容；小组件基于同一属性模型渲染锁屏与动态岛屿界面；系统负责活动的生命周期与显示。

```mermaid
sequenceDiagram
participant APP as "NodeAppModel"
participant LAM as "LiveActivityManager"
participant AK as "ActivityKit"
participant W as "OpenClawLiveActivity"
APP->>LAM : "请求启动/更新活动"
alt 当前无活动
LAM->>AK : "Activity.request(...)"
AK-->>LAM : "返回活动实例"
else 已有活动
LAM->>AK : "Activity.update(content)"
AK-->>LAM : "更新完成"
end
AK-->>W : "推送最新状态"
W-->>W : "根据状态渲染锁屏/动态岛屿"
```

图表来源
- [NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L1895-L1903)
- [LiveActivityManager.swift](file://apps/ios/Sources/LiveActivity/LiveActivityManager.swift#L27-L54)
- [OpenClawLiveActivity.swift](file://apps/ios/ActivityWidget/OpenClawLiveActivity.swift#L5-L33)

章节来源
- [NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L1895-L1903)
- [LiveActivityManager.swift](file://apps/ios/Sources/LiveActivity/LiveActivityManager.swift#L27-L54)
- [OpenClawLiveActivity.swift](file://apps/ios/ActivityWidget/OpenClawLiveActivity.swift#L5-L33)

## 组件详解

### 活动属性与状态模型
- 属性键
  - 包含代理名与会话键，用于区分不同会话与代理实例，便于在多实例场景下进行状态隔离与追踪。
- 内容状态
  - 提供状态文本、空闲/断开/连接中的布尔标记与开始时间，小组件据此决定渲染样式与尾部信息（如计时器或断网图标）。
- 预览与调试
  - 提供预览状态常量，便于在开发阶段快速验证小组件外观与交互。

```mermaid
classDiagram
class OpenClawActivityAttributes {
+String agentName
+String sessionKey
}
class ContentState {
+String statusText
+Bool isIdle
+Bool isDisconnected
+Bool isConnecting
+Date startedAt
}
OpenClawActivityAttributes --> ContentState : "包含"
```

图表来源
- [OpenClawActivityAttributes.swift](file://apps/ios/Sources/LiveActivity/OpenClawActivityAttributes.swift#L5-L16)

章节来源
- [OpenClawActivityAttributes.swift](file://apps/ios/Sources/LiveActivity/OpenClawActivityAttributes.swift#L1-L45)

### 活动管理器
- 单例与日志
  - 使用单例模式集中管理活动生命周期，内部记录关键事件日志，便于问题定位。
- 启动与去重
  - 启动时检查系统授权与现有活动集合，保留最新的活动实例并结束其他重复实例，避免 UI 与系统状态不一致。
- 状态更新
  - 提供连接中、空闲、断开三态的快速构建与更新方法，统一由活动实例异步更新。
- 活动可用性检测
  - 通过活动状态判断当前活动是否仍处于活跃状态，若非活跃则清空缓存实例，保证后续操作正确性。

```mermaid
flowchart TD
Start(["进入 startActivity"]) --> Hydrate["去重与提取当前活动"]
Hydrate --> HasAct{"已有活动？"}
HasAct --> |是| UpdateConn["更新为连接中状态"]
HasAct --> |否| CheckAuth["检查系统授权"]
CheckAuth --> AuthOK{"授权已开启？"}
AuthOK --> |否| LogSkip["记录日志并跳过启动"]
AuthOK --> |是| Create["创建活动实例"]
Create --> UpdateConn
UpdateConn --> End(["完成"])
```

图表来源
- [LiveActivityManager.swift](file://apps/ios/Sources/LiveActivity/LiveActivityManager.swift#L27-L97)

章节来源
- [LiveActivityManager.swift](file://apps/ios/Sources/LiveActivity/LiveActivityManager.swift#L1-L125)

### 小组件视图
- 锁屏视图
  - 左侧状态圆点按三态着色，中间为品牌与状态文本，右侧根据状态显示进度、断网图标或计时器。
- 动态岛屿
  - 在展开区域以“左侧指示点 + 中间文本 + 右侧图标/计时”的布局呈现；紧凑与最小化视图分别适配不同空间。
- 状态映射
  - 断开/连接中/空闲/其他四种状态对应不同颜色与尾部元素，确保用户在锁屏即可直观感知连接健康度。

```mermaid
flowchart TD
S["接收最新状态"] --> IsConn{"isConnecting?"}
IsConn --> |是| ShowProg["显示进度条"]
IsConn --> |否|
IsDisc{"isDisconnected?"}
IsDisc --> |是| ShowSlash["显示断网图标"]
IsDisc --> |否|
IsIdle{"isIdle?"}
IsIdle --> |是| ShowAntenna["显示天线图标"]
IsIdle --> |否| ShowTimer["显示已连接时长"]
```

图表来源
- [OpenClawLiveActivity.swift](file://apps/ios/ActivityWidget/OpenClawLiveActivity.swift#L53-L84)

章节来源
- [OpenClawLiveActivity.swift](file://apps/ios/ActivityWidget/OpenClawLiveActivity.swift#L1-L85)

### 应用层编排与状态同步
- 连接建立/重连
  - 在连接成功后将活动切换为空闲态，向用户传达“可工作”的状态。
- 断开/离线
  - 在断开或离线时将活动切换为断开态，提示用户网络异常。
- 连接中
  - 在尝试连接或重连过程中将活动切换为连接中态，避免用户误以为已连接。
- 启动时机
  - 若当前无活动，则启动新活动；否则仅更新状态，减少不必要的创建与销毁。

```mermaid
sequenceDiagram
participant NAM as "NodeAppModel"
participant LAM as "LiveActivityManager"
NAM->>LAM : "handleReconnect()"
LAM->>LAM : "updateCurrent(idleState)"
NAM->>LAM : "handleDisconnect()"
LAM->>LAM : "updateCurrent(disconnectedState)"
NAM->>LAM : "handleConnecting()"
LAM->>LAM : "updateCurrent(connectingState)"
NAM->>LAM : "startActivity(agentName, sessionKey)"
LAM->>LAM : "去重并创建活动"
```

图表来源
- [NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L1700-L1903)
- [LiveActivityManager.swift](file://apps/ios/Sources/LiveActivity/LiveActivityManager.swift#L56-L66)

章节来源
- [NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L1700-L1903)
- [LiveActivityManager.swift](file://apps/ios/Sources/LiveActivity/LiveActivityManager.swift#L56-L66)

### macOS 工作活动存储（对比参考）
- 作用
  - 记录作业与工具类活动的会话键、角色、类型、标签与时间戳，推导当前工作状态与图标状态，辅助 macOS 上的活动可视化与状态管理。
- 关键点
  - 通过会话键聚合作业与工具活动，延迟移除工具结果以避免闪烁；根据主会话优先级与最近更新时间选择当前活动。
- 与 LiveActivity 的关系
  - 虽为 macOS 实现，但其“会话键/角色/类型/时间戳”的建模思路可借鉴至 iOS 活动状态设计，提升跨端一致性。

章节来源
- [WorkActivityStore.swift](file://apps/macos/Sources/OpenClaw/WorkActivityStore.swift#L1-L261)

## 依赖关系分析
- 组件耦合
  - NodeAppModel 与 LiveActivityManager 强耦合：前者在连接状态变化时直接驱动后者更新活动状态，确保 UI 与活动状态一致。
  - LiveActivityManager 与 ActivityKit 弱耦合：通过系统 API 创建与更新活动，内部封装错误日志与去重逻辑，降低上层复杂度。
  - 小组件与属性模型弱耦合：小组件仅依赖属性模型提供的状态字段进行渲染，不直接参与业务逻辑。
- 外部依赖
  - iOS 系统 ActivityKit 提供活动生命周期与显示能力；Info.plist 声明支持 LiveActivities 与后台模式，为活动在后台维持与更新提供系统级许可。

```mermaid
graph LR
NAM["NodeAppModel"] --> LAM["LiveActivityManager"]
LAM --> AK["ActivityKit"]
W["OpenClawLiveActivity"] --> ATTR["OpenClawActivityAttributes"]
AK --> W
INFO_APP["Info.plist(iOS)"] --> AK
INFO_WDG["Info.plist(Widget)"] --> AK
```

图表来源
- [NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L1895-L1903)
- [LiveActivityManager.swift](file://apps/ios/Sources/LiveActivity/LiveActivityManager.swift#L1-L125)
- [OpenClawLiveActivity.swift](file://apps/ios/ActivityWidget/OpenClawLiveActivity.swift#L1-L85)
- [OpenClawActivityAttributes.swift](file://apps/ios/Sources/LiveActivity/OpenClawActivityAttributes.swift#L1-L45)
- [Info.plist（iOS 应用）](file://apps/ios/Sources/Info.plist#L67-L68)
- [Info.plist（Activity 小组件）](file://apps/ios/ActivityWidget/Info.plist#L28-L29)

章节来源
- [NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L1895-L1903)
- [LiveActivityManager.swift](file://apps/ios/Sources/LiveActivity/LiveActivityManager.swift#L1-L125)
- [OpenClawLiveActivity.swift](file://apps/ios/ActivityWidget/OpenClawLiveActivity.swift#L1-L85)
- [OpenClawActivityAttributes.swift](file://apps/ios/Sources/LiveActivity/OpenClawActivityAttributes.swift#L1-L45)
- [Info.plist（iOS 应用）](file://apps/ios/Sources/Info.plist#L67-L68)
- [Info.plist（Activity 小组件）](file://apps/ios/ActivityWidget/Info.plist#L28-L29)

## 性能与后台策略
- 后台更新策略
  - 应用 Info.plist 声明了后台模式，结合 LiveActivities 能力，可在后台维持活动显示与状态更新。建议在后台场景下避免频繁刷新，采用节流或按需更新策略。
- 去重与清理
  - 活动管理器在启动时对重复活动进行清理，保留最新实例，减少系统资源占用与渲染冲突。
- 渲染优化
  - 小组件视图根据状态选择轻量渲染（如断开态仅显示图标），降低锁屏与动态岛屿的绘制开销。
- 状态切换成本
  - 连接中/空闲/断开三态切换通过统一工厂方法生成状态对象，避免重复计算与内存抖动。

章节来源
- [LiveActivityManager.swift](file://apps/ios/Sources/LiveActivity/LiveActivityManager.swift#L68-L97)
- [OpenClawLiveActivity.swift](file://apps/ios/ActivityWidget/OpenClawLiveActivity.swift#L53-L84)
- [Info.plist（iOS 应用）](file://apps/ios/Sources/Info.plist#L74-L78)

## 故障排除指南
- 活动未显示
  - 检查应用与小组件 Info.plist 是否均声明支持 LiveActivities；确认应用已获得系统授权。
- 活动状态不更新
  - 确认 NodeAppModel 在连接/断开/重连路径上调用了活动管理器的状态更新方法；检查活动实例是否仍处于活跃状态。
- 重复活动导致显示异常
  - 观察活动管理器的去重逻辑是否正常执行；必要时手动结束旧活动实例。
- 日志定位
  - 活动管理器记录启动与失败日志，可通过系统日志查看具体错误原因（如权限不足、系统拒绝等）。

章节来源
- [LiveActivityManager.swift](file://apps/ios/Sources/LiveActivity/LiveActivityManager.swift#L35-L54)
- [NodeAppModel.swift](file://apps/ios/Sources/Model/NodeAppModel.swift#L1700-L1903)
- [Info.plist（iOS 应用）](file://apps/ios/Sources/Info.plist#L67-L68)
- [Info.plist（Activity 小组件）](file://apps/ios/ActivityWidget/Info.plist#L28-L29)

## 结论
LiveActivity 实时活动系统通过清晰的属性与状态模型、稳健的生命周期管理与小组件渲染，实现了连接健康度的可视化与即时反馈。应用层在关键连接节点驱动状态更新，配合系统级后台能力与去重清理，确保体验稳定与资源高效。建议在后续迭代中进一步完善后台刷新策略与错误恢复路径，持续优化用户感知与系统资源占用。

## 附录：开发指南与最佳实践
- 模板设计
  - 使用统一的属性模型与状态枚举，保证小组件与应用一致渲染；为每种状态提供明确的颜色与图标语义。
- 数据刷新
  - 采用“按需更新”策略，避免高频刷新；在后台场景下增加节流或合并更新。
- 用户体验
  - 在断开/连接中/空闲三态下提供明确的视觉反馈；锁屏视图保持简洁，突出关键信息。
- 权限与后台
  - 确保 Info.plist 正确声明 LiveActivities 能力与必要的后台模式；在首次启动时引导用户授予相关权限。
- 跨平台一致性
  - 参考 macOS 工作活动存储的会话键/角色/类型/时间戳建模，统一跨端活动状态表达。

章节来源
- [OpenClawActivityAttributes.swift](file://apps/ios/Sources/LiveActivity/OpenClawActivityAttributes.swift#L1-L45)
- [OpenClawLiveActivity.swift](file://apps/ios/ActivityWidget/OpenClawLiveActivity.swift#L1-L85)
- [WorkActivityStore.swift](file://apps/macos/Sources/OpenClaw/WorkActivityStore.swift#L1-L261)
- [Info.plist（iOS 应用）](file://apps/ios/Sources/Info.plist#L67-L68)
- [Info.plist（Activity 小组件）](file://apps/ios/ActivityWidget/Info.plist#L28-L29)