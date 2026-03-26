import React, { useState } from "react";
import { Box, Text, useInput } from "ink";
export function MessageInput({ value, onChange, onSubmit, disabled }) {
    const [cursorPosition, setCursorPosition] = useState(0);
    useInput((input, key) => {
        if (disabled)
            return;
        if (key.return) {
            onSubmit(value);
            onChange("");
            setCursorPosition(0);
        }
        else if (key.backspace || key.delete) {
            if (cursorPosition > 0) {
                const newValue = value.slice(0, cursorPosition - 1) + value.slice(cursorPosition);
                onChange(newValue);
                setCursorPosition(cursorPosition - 1);
            }
        }
        else if (key.leftArrow) {
            setCursorPosition(Math.max(0, cursorPosition - 1));
        }
        else if (key.rightArrow) {
            setCursorPosition(Math.min(value.length, cursorPosition + 1));
        }
        else if (key.home) {
            setCursorPosition(0);
        }
        else if (key.end) {
            setCursorPosition(value.length);
        }
        else if (input && !key.tab) { // 忽略 Tab 键
            const newValue = value.slice(0, cursorPosition) + input + value.slice(cursorPosition);
            onChange(newValue);
            setCursorPosition(cursorPosition + input.length);
        }
    });
    return (React.createElement(Box, { borderStyle: "single", borderColor: disabled ? "gray" : "green", paddingX: 1, height: 3 },
        React.createElement(Box, { width: 3 },
            React.createElement(Text, { bold: true, color: disabled ? "gray" : "green" }, ">")),
        React.createElement(Box, { flexGrow: 1 }, disabled ? (React.createElement(Text, { dimColor: true }, "\u7B49\u5F85\u54CD\u5E94...")) : (React.createElement(Text, null,
            value,
            React.createElement(Text, { color: "green" }, "\u2588"))))));
}
//# sourceMappingURL=MessageInput.js.map