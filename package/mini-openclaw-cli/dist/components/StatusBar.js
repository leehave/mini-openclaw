import React from "react";
import { Box, Text } from "ink";
export function StatusBar({ sessionKey, isProcessing, messageCount }) {
    return (React.createElement(Box, { borderStyle: "single", borderColor: "gray", paddingX: 1, height: 3 },
        React.createElement(Box, { width: "30%" },
            React.createElement(Text, { bold: true, color: "cyan" }, "Mini OpenClaw")),
        React.createElement(Box, { width: "40%", justifyContent: "center" },
            React.createElement(Text, { dimColor: true }, "\u4F1A\u8BDD: "),
            React.createElement(Text, null,
                sessionKey.slice(0, 8),
                "...")),
        React.createElement(Box, { width: "30%", justifyContent: "flex-end" }, isProcessing ? (React.createElement(Text, { color: "yellow" }, "\u5904\u7406\u4E2D...")) : (React.createElement(Text, { dimColor: true },
            "\u6D88\u606F: ",
            messageCount)))));
}
//# sourceMappingURL=StatusBar.js.map