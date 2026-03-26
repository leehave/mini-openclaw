import React from "react";
import { Box, Text } from "ink";
const roleColors = {
    user: "green",
    assistant: "blue",
    system: "yellow",
};
const roleLabels = {
    user: "你",
    assistant: "AI",
    system: "系统",
};
export function ChatView({ messages }) {
    return (React.createElement(Box, { flexDirection: "column", padding: 1 }, messages.length === 0 ? (React.createElement(Text, { dimColor: true }, "\u6682\u65E0\u6D88\u606F\uFF0C\u5F00\u59CB\u5BF9\u8BDD\u5427...")) : (messages.map((msg) => (React.createElement(Box, { key: msg.id, flexDirection: "column", marginBottom: 1 },
        React.createElement(Box, null,
            React.createElement(Text, { bold: true, color: roleColors[msg.role] }, roleLabels[msg.role]),
            React.createElement(Text, { dimColor: true },
                " ",
                msg.timestamp.toLocaleTimeString()),
            msg.isStreaming && (React.createElement(Text, { color: "cyan" }, " \u25CF"))),
        React.createElement(Box, { marginLeft: 2 },
            React.createElement(Text, null, msg.content || (msg.isStreaming ? "思考中..." : "")))))))));
}
//# sourceMappingURL=ChatView.js.map