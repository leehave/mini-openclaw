export function createCanvasManager() {
    const layouts = new Map();
    const eventSubscribers = new Map();
    // WebSocket push callbacks registered by canvas package
    const broadcastCallbacks = new Map();
    return {
        setLayout(sessionKey, layout) {
            layouts.set(sessionKey, layout);
        },
        getLayout(sessionKey) {
            return layouts.get(sessionKey) ?? null;
        },
        pushEvent(event) {
            const subs = eventSubscribers.get(event.sessionKey);
            if (subs) {
                for (const handler of subs) {
                    try {
                        handler(event);
                    }
                    catch {
                        // ignore subscriber errors
                    }
                }
            }
        },
        onEvent(sessionKey, handler) {
            let subs = eventSubscribers.get(sessionKey);
            if (!subs) {
                subs = new Set();
                eventSubscribers.set(sessionKey, subs);
            }
            subs.add(handler);
            return () => {
                subs?.delete(handler);
                if (subs?.size === 0)
                    eventSubscribers.delete(sessionKey);
            };
        },
        broadcast(sessionKey, layout) {
            layouts.set(sessionKey, layout);
            const cbs = broadcastCallbacks.get(sessionKey);
            if (cbs) {
                for (const cb of cbs)
                    cb(layout);
            }
        },
    };
}
//# sourceMappingURL=canvas-manager.js.map