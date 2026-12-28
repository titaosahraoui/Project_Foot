import { describe, expect, it, vi } from "vitest";
import { createUpdates, type UpdatePorts } from "./updates";

function fakePorts(overrides: Partial<UpdatePorts> = {}) {
  const installed = vi.fn(async () => {});
  const relaunch = vi.fn(async () => {});
  const ports: UpdatePorts = {
    check: async () => ({ version: "0.1.1", downloadAndInstall: installed }),
    relaunch,
    ...overrides,
  };
  return { ports, installed, relaunch };
}

function create(ports: UpdatePorts, enabled = true) {
  const log = vi.fn();
  return { updates: createUpdates({ ports, enabled, log }), log };
}

describe("checkAtLaunch", () => {
  it("offers the update when one exists", async () => {
    const { updates } = create(fakePorts().ports);

    await updates.checkAtLaunch();

    expect(updates.getSnapshot()).toEqual({ status: "available", version: "0.1.1" });
  });

  it("stays idle when the app is up to date", async () => {
    const { updates } = create(fakePorts({ check: async () => null }).ports);

    await updates.checkAtLaunch();

    expect(updates.getSnapshot()).toEqual({ status: "idle" });
  });

  it("ignores a failed check quietly and logs it", async () => {
    const error = new Error("offline");
    const { updates, log } = create(
      fakePorts({
        check: async () => {
          throw error;
        },
      }).ports,
    );

    await expect(updates.checkAtLaunch()).resolves.toBeUndefined();

    expect(updates.getSnapshot()).toEqual({ status: "idle" });
    expect(log).toHaveBeenCalledWith(error);
  });

  it("does not check at all in a development build", async () => {
    const check = vi.fn(async () => null);
    const { updates } = create(fakePorts({ check }).ports, false);

    await updates.checkAtLaunch();

    expect(check).not.toHaveBeenCalled();
    expect(updates.getSnapshot()).toEqual({ status: "idle" });
  });

  it("checks only once per launch", async () => {
    const check = vi.fn(async () => null);
    const { updates } = create(fakePorts({ check }).ports);

    await updates.checkAtLaunch();
    await updates.checkAtLaunch();

    expect(check).toHaveBeenCalledTimes(1);
  });
});

describe("check", () => {
  it("offers an update published while the app was in the tray", async () => {
    const check = vi.fn<UpdatePorts["check"]>(async () => null);
    const { updates } = create(fakePorts({ check }).ports);
    await updates.checkAtLaunch();
    check.mockResolvedValue({ version: "0.1.2", downloadAndInstall: async () => {} });

    await updates.check();

    expect(updates.getSnapshot()).toEqual({ status: "available", version: "0.1.2" });
  });

  it("leaves a running install alone", async () => {
    let finish!: () => void;
    const { ports } = fakePorts({
      check: async () => ({
        version: "0.1.1",
        downloadAndInstall: () => new Promise<void>((resolve) => (finish = resolve)),
      }),
    });
    const { updates } = create(ports);
    await updates.checkAtLaunch();
    const done = updates.install();

    await updates.check();

    expect(updates.getSnapshot()).toEqual({ status: "installing", version: "0.1.1" });
    finish();
    await done;
  });
});

describe("install", () => {
  it("downloads, installs, then relaunches", async () => {
    const { ports, installed, relaunch } = fakePorts();
    const { updates } = create(ports);
    await updates.checkAtLaunch();

    await updates.install();

    expect(installed).toHaveBeenCalledOnce();
    expect(relaunch).toHaveBeenCalledOnce();
    expect(installed.mock.invocationCallOrder[0]!).toBeLessThan(relaunch.mock.invocationCallOrder[0]!);
  });

  it("shows installing while it works", async () => {
    let finish!: () => void;
    const { ports } = fakePorts({
      check: async () => ({
        version: "0.1.1",
        downloadAndInstall: () => new Promise<void>((resolve) => (finish = resolve)),
      }),
    });
    const { updates } = create(ports);
    await updates.checkAtLaunch();

    const done = updates.install();
    expect(updates.getSnapshot()).toEqual({ status: "installing", version: "0.1.1" });
    finish();
    await done;
  });

  it("reports a failed install and lets the user retry, without relaunching", async () => {
    let attempts = 0;
    const relaunch = vi.fn(async () => {});
    const { updates, log } = create({
      relaunch,
      check: async () => ({
        version: "0.1.1",
        downloadAndInstall: async () => {
          attempts += 1;
          if (attempts === 1) throw new Error("disk full");
        },
      }),
    });
    await updates.checkAtLaunch();

    await updates.install();

    expect(updates.getSnapshot()).toEqual({
      status: "failed",
      version: "0.1.1",
      message: "The update could not be installed. Try again, or keep working and it will retry at the next launch.",
    });
    expect(relaunch).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalled();

    await updates.install();
    expect(relaunch).toHaveBeenCalledOnce();
  });

  it("does nothing when no update is offered", async () => {
    const { ports, relaunch } = fakePorts({ check: async () => null });
    const { updates } = create(ports);
    await updates.checkAtLaunch();

    await updates.install();

    expect(relaunch).not.toHaveBeenCalled();
  });
});

describe("dismiss", () => {
  it("hides the banner for this session", async () => {
    const { updates } = create(fakePorts().ports);
    await updates.checkAtLaunch();

    updates.dismiss();

    expect(updates.getSnapshot()).toEqual({ status: "idle" });
  });
});

describe("subscribe", () => {
  it("notifies on every change and stops after unsubscribe", async () => {
    const { updates } = create(fakePorts().ports);
    const listener = vi.fn();
    const off = updates.subscribe(listener);

    await updates.checkAtLaunch();
    expect(listener).toHaveBeenCalledTimes(1);

    off();
    updates.dismiss();
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
