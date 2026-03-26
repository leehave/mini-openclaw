import React, { useState } from "react";
import { Box, Text, useInput } from "ink";

type MessageInputProps = {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (value: string) => void;
  disabled?: boolean;
};

export function MessageInput({ value, onChange, onSubmit, disabled }: MessageInputProps) {
  const [cursorPosition, setCursorPosition] = useState(0);

  useInput((input, key) => {
    if (disabled) return;

    if (key.return) {
      onSubmit(value);
      onChange("");
      setCursorPosition(0);
    } else if (key.backspace || key.delete) {
      if (cursorPosition > 0) {
        const newValue = value.slice(0, cursorPosition - 1) + value.slice(cursorPosition);
        onChange(newValue);
        setCursorPosition(cursorPosition - 1);
      }
    } else if (key.leftArrow) {
      setCursorPosition(Math.max(0, cursorPosition - 1));
    } else if (key.rightArrow) {
      setCursorPosition(Math.min(value.length, cursorPosition + 1));
    } else if (key.home) {
      setCursorPosition(0);
    } else if (key.end) {
      setCursorPosition(value.length);
    } else if (input && !key.tab) {  // 忽略 Tab 键
      const newValue = value.slice(0, cursorPosition) + input + value.slice(cursorPosition);
      onChange(newValue);
      setCursorPosition(cursorPosition + input.length);
    }
  });

  return (
    <Box
      borderStyle="single"
      borderColor={disabled ? "gray" : "green"}
      paddingX={1}
      height={3}
    >
      <Box width={3}>
        <Text bold color={disabled ? "gray" : "green"}>
          {">"}
        </Text>
      </Box>
      <Box flexGrow={1}>
        {disabled ? (
          <Text dimColor>等待响应...</Text>
        ) : (
          <Text>
            {value}
            <Text color="green">█</Text>
          </Text>
        )}
      </Box>
    </Box>
  );
}
