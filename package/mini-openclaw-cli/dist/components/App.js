import React, { useState, useCallback } from "react";
import { Box, Text, useInput, useApp } from "ink";
import { ChatView } from "./ChatView.js";
import { StatusBar } from "./StatusBar.js";
import { MessageInput } from "./MessageInput.js";
import { CommandMenu } from "./CommandMenu.js";
export function App({ agentRunner, sessionKey, systemPrompt }) {
    const { exit } = useApp();
    const [messages, setMessages] = useState([
        {
            id: "welcome",
            role: "system",
            content: "欢迎使用 Mini OpenClaw！输入 /help 查看命令，按 Ctrl+C 退出。",
            timestamp: new Date(),
        },
    ]);
    const [isProcessing, setIsProcessing] = useState(false);
    const [inputValue, setInputValue] = useState("");
    const [showCommandMenu, setShowCommandMenu] = useState(false);
    const addMessage = useCallback((message) => {
        setMessages((prev) => [
            ...prev,
            {
                ...message,
                id: Math.random().toString(36).substring(7),
                timestamp: new Date(),
            },
        ]);
    }, []);
    const updateLastMessage = useCallback((content, isStreaming = false) => {
        setMessages((prev) => {
            const last = prev[prev.length - 1];
            if (last && last.role === "assistant") {
                return [
                    ...prev.slice(0, -1),
                    { ...last, content: last.content + content, isStreaming },
                ];
            }
            return prev;
        });
    }, []);
    const handleSubmit = useCallback(async (text) => {
        if (!text.trim())
            return;
        // 处理命令
        if (text.startsWith("/")) {
            const cmd = text.slice(1).toLowerCase();
            switch (cmd) {
                case "help":
                    addMessage({
                        role: "system",
                        content: `命令列表：
/help - 显示帮助
/clear - 清空聊天记录
/exit - 退出程序
/session - 显示当前会话`,
                    });
                    break;
                case "clear":
                    setMessages([]);
                    break;
                case "exit":
                case "quit":
                    exit();
                    break;
                case "session":
                    addMessage({
                        role: "system",
                        content: `当前会话: ${sessionKey}`,
                    });
                    break;
                default:
                    addMessage({
                        role: "system",
                        content: `未知命令: /${cmd}`,
                    });
            }
            return;
        }
        // 添加用户消息
        addMessage({ role: "user", content: text });
        setIsProcessing(true);
        // 添加空的助手消息用于流式更新
        addMessage({ role: "assistant", content: "", isStreaming: true });
        try {
            await agentRunner.run(sessionKey, text, {
                onDelta: (delta) => {
                    if (delta.type === "text") {
                        updateLastMessage(delta.text, true);
                    }
                    else if (delta.type === "tool_use_start") {
                        addMessage({
                            role: "system",
                            content: `🔧 正在使用工具: ${delta.name}`,
                        });
                    }
                    else if (delta.type === "tool_use_result") {
                        // 工具结果已在 core 中处理
                    }
                },
            });
            // 标记流式结束
            setMessages((prev) => {
                const last = prev[prev.length - 1];
                if (last && last.role === "assistant") {
                    return [...prev.slice(0, -1), { ...last, isStreaming: false }];
                }
                return prev;
            });
        }
        catch (err) {
            addMessage({
                role: "system",
                content: `❌ 错误: ${err instanceof Error ? err.message : String(err)}`,
            });
        }
        finally {
            setIsProcessing(false);
        }
    }, [agentRunner, sessionKey, addMessage, updateLastMessage, exit]);
    useInput((input, key) => {
        // 只在菜单显示时处理 ESC
        if (key.escape && showCommandMenu) {
            setShowCommandMenu(false);
            return;
        }
        // 只在非菜单状态下处理 Tab 和 /
        if (!showCommandMenu && !isProcessing) {
            if (key.tab) {
                setShowCommandMenu(true);
            }
            // / 键单独处理，需要清空输入框
            if (input === "/") {
                setInputValue("");
                setShowCommandMenu(true);
            }
        }
    });
    const handleCommandSelect = useCallback((cmd) => {
        setShowCommandMenu(false);
        switch (cmd) {
            case "message":
                // 直接返回输入模式
                break;
            case "help":
                addMessage({
                    role: "system",
                    content: `命令列表：
/help - 显示帮助
/clear - 清空聊天记录
/exit - 退出程序
/session - 显示当前会话

快捷键：
Tab 或 / - 打开命令菜单
ESC - 退出菜单/程序
Ctrl+C - 强制退出`,
                });
                break;
            case "clear":
                setMessages([]);
                addMessage({
                    role: "system",
                    content: "聊天记录已清空",
                });
                break;
            case "session":
                addMessage({
                    role: "system",
                    content: `当前会话: ${sessionKey}`,
                });
                break;
            case "exit":
                exit();
                break;
        }
    }, [addMessage, exit, sessionKey]);
    return (React.createElement(Box, { flexDirection: "column", height: "100%" },
        React.createElement(StatusBar, { sessionKey: sessionKey, isProcessing: isProcessing, messageCount: messages.length }),
        showCommandMenu ? (React.createElement(CommandMenu, { onSelect: handleCommandSelect, onCancel: () => setShowCommandMenu(false) })) : (React.createElement(React.Fragment, null,
            React.createElement(Box, { flexGrow: 1 },
                React.createElement(ChatView, { messages: messages })),
            React.createElement(MessageInput, { value: inputValue, onChange: setInputValue, onSubmit: handleSubmit, disabled: isProcessing }),
            React.createElement(Box, { paddingX: 1 },
                React.createElement(Text, { dimColor: true }, "\u6309 Tab \u6216 / \u6253\u5F00\u547D\u4EE4\u83DC\u5355 | ESC \u9000\u51FA"))))));
}
//# sourceMappingURL=App.js.map