import React from "react";
import { Box, Text, Spacer } from "ink";
import type { Message } from "./App.js";

const roleColors = {
  user: "green",
  assistant: "blue",
  system: "yellow",
} as const;

const roleLabels = {
  user: "你",
  assistant: "AI",
  system: "系统",
} as const;

type ChatViewProps = {
  messages: Message[];
};

export function ChatView({ messages }: ChatViewProps) {
  return (
    <Box flexDirection="column" padding={1}>
      {messages.length === 0 ? (
        <Text dimColor>暂无消息，开始对话吧...</Text>
      ) : (
        messages.map((msg) => (
          <Box key={msg.id} flexDirection="column" marginBottom={1}>
            <Box>
              <Text bold color={roleColors[msg.role]}>
                {roleLabels[msg.role]}
              </Text>
              <Text dimColor> {msg.timestamp.toLocaleTimeString()}</Text>
              {msg.isStreaming && (
                <Text color="cyan"> ●</Text>
              )}
            </Box>
            <Box marginLeft={2}>
              <Text>{msg.content || (msg.isStreaming ? "思考中..." : "")}</Text>
            </Box>
          </Box>
        ))
      )}
    </Box>
  );
}
