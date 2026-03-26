import React, { useState } from "react";
import { Box, Text, useInput } from "ink";
import SelectInput from "ink-select-input";

export type CommandItem = {
  label: string;
  value: string;
  description?: string;
};

const commands: CommandItem[] = [
  { label: "💬 发送消息", value: "message", description: "输入消息与 AI 对话" },
  { label: "❓ 显示帮助", value: "help", description: "显示可用命令列表" },
  { label: "🗑️  清空记录", value: "clear", description: "清空聊天记录" },
  { label: "📋 会话信息", value: "session", description: "显示当前会话 ID" },
  { label: "🚪 退出程序", value: "exit", description: "退出 Mini OpenClaw" },
];

type CommandMenuProps = {
  onSelect: (value: string) => void;
  onCancel: () => void;
};

export function CommandMenu({ onSelect, onCancel }: CommandMenuProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);

  useInput((input, key) => {
    if (key.escape) {
      onCancel();
    }
  });

  const handleSelect = (item: { label: string; value: string }) => {
    onSelect(item.value);
  };

  const selectedCommand = commands[selectedIndex];

  return (
    <Box flexDirection="column" padding={1}>
      <Box marginBottom={1}>
        <Text bold color="cyan">
          🎮 命令菜单
        </Text>
        <Text dimColor> (按 ESC 或 q 返回)</Text>
      </Box>

      <Box>
        <SelectInput
          items={commands.map((cmd) => ({ label: cmd.label, value: cmd.value }))}
          onSelect={handleSelect}
          onHighlight={(item) => {
            const index = commands.findIndex((c) => c.value === item.value);
            setSelectedIndex(index);
          }}
        />
      </Box>

      {selectedCommand?.description && (
        <Box marginTop={1} padding={1} borderStyle="single" borderColor="gray">
          <Text dimColor>{selectedCommand.description}</Text>
        </Box>
      )}
    </Box>
  );
}
