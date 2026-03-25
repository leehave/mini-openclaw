import type {
  ExecApprovalRequest,
  ExecApprovalDecision,
} from "@mini-openclaw/plugin-sdk";
import type { ApprovalStore } from "./types.js";

type PendingWaiter = {
  resolve: (decision: ExecApprovalDecision | null) => void;
  timeoutId: NodeJS.Timeout;
};

export function createApprovalStore(): ApprovalStore {
  const requests = new Map<string, ExecApprovalRequest>();
  const waiters = new Map<string, PendingWaiter>();

  return {
    register(request) {
      requests.set(request.id, request);
    },

    get(approvalId) {
      return requests.get(approvalId) ?? null;
    },

    resolve(approvalId, decision) {
      const request = requests.get(approvalId);
      if (!request) return false;
      requests.delete(approvalId);
      const waiter = waiters.get(approvalId);
      if (waiter) {
        clearTimeout(waiter.timeoutId);
        waiters.delete(approvalId);
        waiter.resolve(decision);
      }
      return true;
    },

    waitForDecision(approvalId, timeoutMs = 120_000) {
      return new Promise<ExecApprovalDecision | null>((resolve) => {
        const timeoutId = setTimeout(() => {
          waiters.delete(approvalId);
          resolve(null);
        }, timeoutMs);
        waiters.set(approvalId, { resolve, timeoutId });
      });
    },

    list() {
      return Array.from(requests.values());
    },
  };
}
