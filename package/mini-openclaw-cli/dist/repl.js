import readline from "node:readline";
const PROMPT = "\n> ";
export async function runCliRepl(opts) {
    const { agentRunner, sessionKey } = opts;
    const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout,
        terminal: true,
        prompt: PROMPT,
    });
    console.log("Mini OpenClaw CLI — type your message or /help for commands");
    console.log(`Session: ${sessionKey}`);
    console.log("─".repeat(50));
    rl.prompt();
    rl.on("line", async (line) => {
        const text = line.trim();
        if (!text) {
            rl.prompt();
            return;
        }
        // Slash commands
        if (text.startsWith("/")) {
            await handleSlashCommand(text, rl);
            rl.prompt();
            return;
        }
        rl.pause();
        try {
            process.stdout.write("\n");
            // Stream response via onDelta
            await agentRunner.run(sessionKey, text, {
                onDelta: (delta) => {
                    if (delta.type === "text") {
                        process.stdout.write(delta.text);
                    }
                    else if (delta.type === "tool_use_start") {
                        process.stdout.write(`\n[Tool: ${delta.name}] running...\n`);
                    }
                    else if (delta.type === "tool_use_result") {
                        const text = delta.result.content
                            .filter((c) => c.type === "text")
                            .map((c) => (c.type === "text" ? c.text : ""))
                            .join("");
                        if (text)
                            process.stdout.write(`[Result]: ${text.slice(0, 200)}${text.length > 200 ? "..." : ""}\n`);
                    }
                },
            });
            process.stdout.write("\n");
        }
        catch (err) {
            process.stdout.write(`\nError: ${err instanceof Error ? err.message : String(err)}\n`);
        }
        rl.resume();
        rl.prompt();
    });
    rl.on("close", () => {
        console.log("\nGoodbye.");
        process.exit(0);
    });
    // Keep process alive until readline closes
    await new Promise((resolve) => {
        rl.on("close", resolve);
    });
}
async function handleSlashCommand(cmd, rl) {
    const parts = cmd.slice(1).split(" ");
    const command = parts[0]?.toLowerCase() ?? "";
    switch (command) {
        case "help":
            console.log(`
Commands:
  /help          Show this help
  /exit          Exit the REPL
  /session       Show current session key
  /clear         Clear the terminal
`.trim());
            break;
        case "exit":
        case "quit":
            rl.close();
            break;
        case "clear":
            process.stdout.write("\x1Bc");
            break;
        default:
            console.log(`Unknown command: /${command}`);
    }
}
//# sourceMappingURL=repl.js.map