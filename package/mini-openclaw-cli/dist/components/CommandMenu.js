import React, { useState } from "react";
import { Box, Text, useInput } from "ink";
import SelectInput from "ink-select-input";
const commands = [
    { label: "💬 发送消息", value: "message", description: "输入消息与 AI 对话" },
    { label: "❓ 显示帮助", value: "help", description: "显示可用命令列表" },
    { label: "🗑️  清空记录", value: "clear", description: "清空聊天记录" },
    { label: "📋 会话信息", value: "session", description: "显示当前会话 ID" },
    { label: "🚪 退出程序", value: "exit", description: "退出 Mini OpenClaw" },
];
export function CommandMenu({ onSelect, onCancel }) {
    const [selectedIndex, setSelectedIndex] = useState(0);
    useInput((input, key) => {
        if (key.escape) {
            onCancel();
        }
    });
    const handleSelect = (item) => {
        onSelect(item.value);
    };
    const selectedCommand = commands[selectedIndex];
    return (React.createElement(Box, { flexDirection: "column", padding: 1 },
        React.createElement(Box, { marginBottom: 1 },
            React.createElement(Text, { bold: true, color: "cyan" }, "\uD83C\uDFAE \u547D\u4EE4\u83DC\u5355"),
            React.createElement(Text, { dimColor: true }, " (\u6309 ESC \u6216 q \u8FD4\u56DE)")),
        React.createElement(Box, null,
            React.createElement(SelectInput, { items: commands.map((cmd) => ({ label: cmd.label, value: cmd.value })), onSelect: handleSelect, onHighlight: (item) => {
                    const index = commands.findIndex((c) => c.value === item.value);
                    setSelectedIndex(index);
                } })),
        selectedCommand?.description && (React.createElement(Box, { marginTop: 1, padding: 1, borderStyle: "single", borderColor: "gray" },
            React.createElement(Text, { dimColor: true }, selectedCommand.description)))));
}
//# sourceMappingURL=CommandMenu.js.map