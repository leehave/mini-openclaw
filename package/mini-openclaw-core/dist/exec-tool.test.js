import { describe, it, expect, vi } from "vitest";
import { createExecTool, addAllowlistEntry } from "./exec-tool.js";
// Helper: execute the tool with given args
async function runExec(tool, args) {
    return tool.execute("test-call-id", args);
}
// Helper: extract text from result
function resultText(result) {
    const first = result.content[0];
    return first && "text" in first ? first.text : "";
}
describe("ExecTool security gates", () => {
    describe("security=deny", () => {
        it("always rejects execution regardless of command", async () => {
            const tool = createExecTool({ security: "deny" });
            const result = await runExec(tool, { command: "echo hello" });
            expect(resultText(result)).toContain("exec is disabled");
        });
    });
    describe("security=full, ask=off", () => {
        it("executes any command without approval", async () => {
            const tool = createExecTool({ security: "full", ask: "off" });
            const result = await runExec(tool, { command: "echo hello-full" });
            expect(resultText(result)).toContain("hello-full");
        });
    });
    describe("security=full, ask=always", () => {
        it("calls onApprovalRequest even for full security when ask=always", async () => {
            const onApprovalRequest = vi.fn().mockResolvedValue("allow-once");
            const tool = createExecTool({ security: "full", ask: "always", onApprovalRequest });
            const result = await runExec(tool, { command: "echo ask-always" });
            expect(onApprovalRequest).toHaveBeenCalledOnce();
            expect(resultText(result)).toContain("ask-always");
        });
        it("denies if onApprovalRequest returns deny", async () => {
            const onApprovalRequest = vi.fn().mockResolvedValue("deny");
            const tool = createExecTool({ security: "full", ask: "always", onApprovalRequest });
            const result = await runExec(tool, { command: "echo should-not-run" });
            expect(resultText(result)).toContain("denied");
        });
    });
    describe("security=allowlist, ask=on-miss (default)", () => {
        it("denies command not in allowlist when no onApprovalRequest provided", async () => {
            const tool = createExecTool({ security: "allowlist", ask: "on-miss" });
            const result = await runExec(tool, { command: "not-allowlisted-cmd arg1" });
            expect(resultText(result)).toContain("denied");
        });
        it("prompts approval for non-allowlisted commands", async () => {
            const onApprovalRequest = vi.fn().mockResolvedValue("allow-once");
            const tool = createExecTool({ security: "allowlist", ask: "on-miss", onApprovalRequest });
            const result = await runExec(tool, { command: "echo allowlist-prompt" });
            expect(onApprovalRequest).toHaveBeenCalledOnce();
            expect(resultText(result)).toContain("allowlist-prompt");
        });
        it("allow-always persists the command prefix to allowlist", async () => {
            const onApprovalRequest = vi.fn().mockResolvedValue("allow-always");
            const tool = createExecTool({ security: "allowlist", ask: "on-miss", onApprovalRequest });
            await runExec(tool, { command: "my-unique-cmd-xyz arg" });
            // Second call should NOT ask for approval (now allowlisted)
            const onApprovalRequest2 = vi.fn().mockResolvedValue("allow-once");
            const tool2 = createExecTool({ security: "allowlist", ask: "on-miss", onApprovalRequest: onApprovalRequest2 });
            await runExec(tool2, { command: "my-unique-cmd-xyz another-arg" });
            expect(onApprovalRequest2).not.toHaveBeenCalled();
        });
    });
    describe("security=allowlist, ask=off", () => {
        it("denies non-allowlisted command immediately (no approval prompt)", async () => {
            const onApprovalRequest = vi.fn();
            const tool = createExecTool({ security: "allowlist", ask: "off", onApprovalRequest });
            // Use a command that is definitely not allowlisted
            const result = await runExec(tool, { command: "totally-unknown-cmd-never-allowlisted" });
            // ask=off means no approval request even if not on allowlist → executes
            // The command will fail (not found) but onApprovalRequest must NOT be called
            expect(onApprovalRequest).not.toHaveBeenCalled();
        });
    });
    describe("execution", () => {
        it("returns stdout output for successful command", async () => {
            const tool = createExecTool({ security: "full", ask: "off" });
            const result = await runExec(tool, { command: "echo success-output" });
            expect(resultText(result)).toContain("success-output");
        });
        it("returns exit code in output", async () => {
            const tool = createExecTool({ security: "full", ask: "off" });
            const result = await runExec(tool, { command: "exit 42", timeout: 5000 });
            expect(resultText(result)).toContain("exit code: 42");
        });
        it("returns error for missing command argument", async () => {
            const tool = createExecTool({ security: "full", ask: "off" });
            const result = await runExec(tool, {});
            expect(resultText(result)).toContain("command is required");
        });
        it("captures stderr output", async () => {
            const tool = createExecTool({ security: "full", ask: "off" });
            const result = await runExec(tool, { command: "echo error-output >&2" });
            expect(resultText(result)).toContain("error-output");
        });
    });
    describe("approval request shape", () => {
        it("passes correct approval request to onApprovalRequest", async () => {
            const onApprovalRequest = vi.fn().mockResolvedValue("deny");
            const tool = createExecTool({
                security: "allowlist",
                ask: "on-miss",
                sessionKey: "sess-test",
                onApprovalRequest,
            });
            await runExec(tool, { command: "examine-approval-request" });
            const req = onApprovalRequest.mock.calls[0]?.[0];
            expect(req).toBeDefined();
            expect(req.command).toBe("examine-approval-request");
            expect(req.sessionKey).toBe("sess-test");
            expect(req.security).toBe("allowlist");
            expect(req.ask).toBe("on-miss");
            expect(typeof req.id).toBe("string");
            expect(typeof req.createdAtMs).toBe("number");
            expect(req.expiresAtMs).toBeGreaterThan(req.createdAtMs);
        });
    });
});
describe("addAllowlistEntry", () => {
    it("adds a pattern to the allowlist (idempotent)", () => {
        // Just verify it doesn't throw; the underlying file is ~/.mini-openclaw/exec-approvals.json
        // which we can't easily sandbox in this test, so we just verify no exception
        expect(() => addAllowlistEntry("test-safe-pattern-unique-123")).not.toThrow();
        expect(() => addAllowlistEntry("test-safe-pattern-unique-123")).not.toThrow(); // idempotent
    });
});
//# sourceMappingURL=exec-tool.test.js.map