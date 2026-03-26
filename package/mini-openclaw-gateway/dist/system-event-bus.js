export function createSystemEventBus() {
    // sessionKey → list of queued events not yet drained
    const queues = new Map();
    // sessionKey → active subscribers
    const subscribers = new Map();
    function getOrCreateQueue(sessionKey) {
        let q = queues.get(sessionKey);
        if (!q) {
            q = [];
            queues.set(sessionKey, q);
        }
        return q;
    }
    return {
        enqueue(text, opts) {
            const event = {
                text,
                sessionKey: opts.sessionKey,
                contextKey: opts.contextKey,
                createdAt: Date.now(),
            };
            getOrCreateQueue(opts.sessionKey).push(event);
            // Notify active subscribers immediately
            const subs = subscribers.get(opts.sessionKey);
            if (subs) {
                for (const handler of subs) {
                    try {
                        handler(event);
                    }
                    catch {
                        // subscriber errors must not affect the bus
                    }
                }
            }
        },
        subscribe(sessionKey, handler) {
            let subs = subscribers.get(sessionKey);
            if (!subs) {
                subs = new Set();
                subscribers.set(sessionKey, subs);
            }
            subs.add(handler);
            return () => {
                subs?.delete(handler);
                if (subs?.size === 0) {
                    subscribers.delete(sessionKey);
                }
            };
        },
        drain(sessionKey) {
            const q = queues.get(sessionKey);
            if (!q || q.length === 0)
                return [];
            const drained = [...q];
            queues.set(sessionKey, []);
            return drained;
        },
    };
}
//# sourceMappingURL=system-event-bus.js.map