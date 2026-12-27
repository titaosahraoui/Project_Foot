import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  processOutbox: vi.fn(),
  heartbeat: vi.fn(),
  closeWorker: vi.fn(),
  closeQueue: vi.fn(),
  reconcile: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
}));

vi.mock("./modules/notifications/notifications.service", () => ({ processOutbox: mocks.processOutbox }));
vi.mock("./modules/auth/external-sign-in/external-sign-in.service", () => ({ revokeDueAppleTokens: vi.fn() }));
vi.mock("./lib/observability", () => ({ recordWorkerHeartbeat: mocks.heartbeat }));
vi.mock("./lib/queue", () => ({ closeLifecycleQueue: mocks.closeQueue }));
vi.mock("./lib/logger", () => ({ logger: { info: vi.fn(), warn: mocks.warn, error: mocks.error } }));
vi.mock("./workers/lifecycle.worker", () => ({
  reconcileLifecycleDeadlines: mocks.reconcile,
  createLifecycleWorker: () => ({ close: mocks.closeWorker }),
}));

import { startWorker } from "./worker";

describe("worker outbox polling", () => {
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.clearAllMocks(); });

  it("polls, logs failures and stops polling on shutdown", async () => {
    vi.useFakeTimers();
    mocks.processOutbox.mockRejectedValueOnce(new Error("database unavailable"));
    const handlers = new Map<string, () => Promise<void>>();
    vi.spyOn(process, "on").mockImplementation(((signal: string, handler: () => Promise<void>) => {
      handlers.set(signal, handler);
      return process;
    }) as typeof process.on);
    vi.spyOn(process, "exit").mockImplementation((() => undefined) as never);

    await startWorker();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(mocks.processOutbox).toHaveBeenCalledTimes(1);
    expect(mocks.error).toHaveBeenCalledWith({ error: "database unavailable" }, "Failed to process notification outbox");
    await handlers.get("SIGTERM")!();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(mocks.processOutbox).toHaveBeenCalledTimes(1);
    expect(mocks.closeWorker).toHaveBeenCalledOnce();
    expect(mocks.closeQueue).toHaveBeenCalledOnce();
  });

  it("embedded in the web process: no signal handlers or exit, and stop() shuts it down", async () => {
    vi.useFakeTimers();
    const on = vi.spyOn(process, "on");
    const exit = vi.spyOn(process, "exit").mockImplementation((() => undefined) as never);

    const { stop } = await startWorker({ embedded: true });
    expect(on).not.toHaveBeenCalledWith("SIGTERM", expect.anything());
    expect(on).not.toHaveBeenCalledWith("SIGINT", expect.anything());

    await stop();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(mocks.processOutbox).not.toHaveBeenCalled();
    expect(mocks.closeWorker).toHaveBeenCalledOnce();
    expect(mocks.closeQueue).toHaveBeenCalledOnce();
    expect(exit).not.toHaveBeenCalled();
  });
});
