export function createApprovalStore() {
    const requests = new Map();
    const waiters = new Map();
    return {
        register(request) {
            requests.set(request.id, request);
        },
        get(approvalId) {
            return requests.get(approvalId) ?? null;
        },
        resolve(approvalId, decision) {
            const request = requests.get(approvalId);
            if (!request)
                return false;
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
            return new Promise((resolve) => {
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
//# sourceMappingURL=approval-store.js.map