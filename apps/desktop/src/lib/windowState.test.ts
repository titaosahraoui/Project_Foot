import { describe, expect, it, vi } from "vitest";
import { createWindowState, type WindowPort } from "./windowState";

/** A window whose `isMaximized` answers are given by hand, in any order. */
function fakeWindow() {
  const reads: { answer(value: boolean): Promise<void>; fail(): Promise<void> }[] = [];
  let resized = () => {};
  const settle = () => new Promise<void>((done) => setTimeout(done, 0));
  const port: WindowPort = {
    minimize: async () => {},
    toggleMaximize: async () => {},
    close: async () => {},
    isMaximized: () =>
      new Promise<boolean>((resolve, reject) => {
        reads.push({
          answer: (value) => (resolve(value), settle()),
          fail: () => (reject(new Error("window gone")), settle()),
        });
      }),
    onResized: async (handler) => {
      resized = handler;
      return () => {};
    },
  };
  return { port, reads, resize: () => resized() };
}

describe("createWindowState", () => {
  it("starts as not maximized, then reads the window", async () => {
    const { port, reads } = fakeWindow();
    const state = createWindowState(port);
    const listener = vi.fn();
    state.subscribe(listener);
    expect(state.getSnapshot()).toBe(false);

    await reads[0]!.answer(true);
    expect(state.getSnapshot()).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("reads again after each resize", async () => {
    const { port, reads, resize } = fakeWindow();
    const state = createWindowState(port);
    await reads[0]!.answer(true);

    resize();
    await reads[1]!.answer(false);
    expect(state.getSnapshot()).toBe(false);
  });

  it("keeps the newest answer when an older one arrives late", async () => {
    const { port, reads, resize } = fakeWindow();
    const state = createWindowState(port);
    resize();
    resize();

    await reads[2]!.answer(true);
    await reads[1]!.answer(false);
    expect(state.getSnapshot()).toBe(true);
  });

  it("keeps the last state when the window cannot be read", async () => {
    const { port, reads, resize } = fakeWindow();
    const state = createWindowState(port);
    await reads[0]!.answer(true);

    resize();
    await reads[1]!.fail();
    expect(state.getSnapshot()).toBe(true);
  });

  it("does not notify when nothing changed, or after unsubscribing", async () => {
    const { port, reads, resize } = fakeWindow();
    const state = createWindowState(port);
    const listener = vi.fn();
    const unsubscribe = state.subscribe(listener);
    await reads[0]!.answer(true);
    resize();
    await reads[1]!.answer(true);
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
    resize();
    await reads[2]!.answer(false);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
