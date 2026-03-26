import { describe, it, expect, vi } from "vitest";
import { createSystemEventBus } from "./system-event-bus.js";
describe("SystemEventBus", () => {
    it("enqueue adds event to queue", () => {
        const bus = createSystemEventBus();
        bus.enqueue("hello", { sessionKey: "s1" });
        const events = bus.drain("s1");
        expect(events).toHaveLength(1);
        expect(events[0]?.text).toBe("hello");
        expect(events[0]?.sessionKey).toBe("s1");
    });
    it("drain returns all queued events and clears the queue", () => {
        const bus = createSystemEventBus();
        bus.enqueue("msg1", { sessionKey: "s2" });
        bus.enqueue("msg2", { sessionKey: "s2" });
        const first = bus.drain("s2");
        expect(first).toHaveLength(2);
        const second = bus.drain("s2");
        expect(second).toHaveLength(0);
    });
    it("drain on unknown sessionKey returns empty array", () => {
        const bus = createSystemEventBus();
        expect(bus.drain("no-such-session")).toEqual([]);
    });
    it("enqueue immediately notifies active subscribers", () => {
        const bus = createSystemEventBus();
        const handler = vi.fn();
        bus.subscribe("s3", handler);
        bus.enqueue("ping", { sessionKey: "s3", contextKey: "ctx-1" });
        expect(handler).toHaveBeenCalledOnce();
        const event = handler.mock.calls[0]?.[0];
        expect(event?.text).toBe("ping");
        expect(event?.contextKey).toBe("ctx-1");
    });
    it("subscriber receives event with createdAt timestamp", () => {
        const before = Date.now();
        const bus = createSystemEventBus();
        const handler = vi.fn();
        bus.subscribe("s4", handler);
        bus.enqueue("ts-test", { sessionKey: "s4" });
        const after = Date.now();
        const event = handler.mock.calls[0]?.[0];
        expect(event?.createdAt).toBeGreaterThanOrEqual(before);
        expect(event?.createdAt).toBeLessThanOrEqual(after);
    });
    it("unsubscribe removes the handler", () => {
        const bus = createSystemEventBus();
        const handler = vi.fn();
        const unsubscribe = bus.subscribe("s5", handler);
        unsubscribe();
        bus.enqueue("after-unsub", { sessionKey: "s5" });
        expect(handler).not.toHaveBeenCalled();
    });
    it("subscriber error does not affect other subscribers", () => {
        const bus = createSystemEventBus();
        const badHandler = vi.fn(() => { throw new Error("boom"); });
        const goodHandler = vi.fn();
        bus.subscribe("s6", badHandler);
        bus.subscribe("s6", goodHandler);
        expect(() => bus.enqueue("event", { sessionKey: "s6" })).not.toThrow();
        expect(goodHandler).toHaveBeenCalledOnce();
    });
    it("events for different sessions are isolated", () => {
        const bus = createSystemEventBus();
        bus.enqueue("for-s7", { sessionKey: "s7" });
        bus.enqueue("for-s8", { sessionKey: "s8" });
        expect(bus.drain("s7")).toHaveLength(1);
        expect(bus.drain("s8")).toHaveLength(1);
        expect(bus.drain("s7")[0]?.text).toBe(undefined); // already drained
    });
    it("multiple subscribers on same session all receive the event", () => {
        const bus = createSystemEventBus();
        const h1 = vi.fn();
        const h2 = vi.fn();
        bus.subscribe("s9", h1);
        bus.subscribe("s9", h2);
        bus.enqueue("broadcast", { sessionKey: "s9" });
        expect(h1).toHaveBeenCalledOnce();
        expect(h2).toHaveBeenCalledOnce();
    });
});
//# sourceMappingURL=system-event-bus.test.js.map