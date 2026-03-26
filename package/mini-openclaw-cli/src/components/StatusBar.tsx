import React from "react";
import { Box, Text } from "ink";

type StatusBarProps = {
  sessionKey: string;
  isProcessing: boolean;
  messageCount: number;
};

export function StatusBar({ sessionKey, isProcessing, messageCount }: StatusBarProps) {
  return (
    <Box
      borderStyle="single"
      borderColor="gray"
      paddingX={1}
      height={3}
    >
      <Box width="30%">
        <Text bold color="cyan">
          Mini OpenClaw
        </Text>
      </Box>
      <Box width="40%" justifyContent="center">
        <Text dimColor>会话: </Text>
        <Text>{sessionKey.slice(0, 8)}...</Text>
      </Box>
      <Box width="30%" justifyContent="flex-end">
        {isProcessing ? (
          <Text color="yellow">处理中...</Text>
        ) : (
          <Text dimColor>消息: {messageCount}</Text>
        )}
      </Box>
    </Box>
  );
}
