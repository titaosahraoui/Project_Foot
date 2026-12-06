/** An update the updater found, as far as the app needs to know. */
export type PendingUpdate = {
  version: string;
  downloadAndInstall(): Promise<void>;
};

/** The Tauri plugin calls, passed in so the rules below are tested without Tauri. */
export type UpdatePorts = {
  /** Resolves `null` when the app is current. Rejects when the update server cannot be reached. */
  check(): Promise<PendingUpdate | null>;
  relaunch(): Promise<void>;
};

export type UpdateSnapshot =
  | { status: "idle" }
  | { status: "available"; version: string }
  | { status: "installing"; version: string }
  | { status: "failed"; version: string; message: string };

export const INSTALL_FAILED_MESSAGE =
  "The update could not be installed. Try again, or keep working and it will retry at the next launch.";

/**
 * The launch-time update rules. One check per launch, never during a session; a failed check is
 * logged and ignored; a failed install is reported and can be retried while the app keeps working.
 */
export function createUpdates({
  ports,
  enabled,
  log,
}: {
  ports: UpdatePorts;
  /** Off in development builds, which have nothing to update to. */
  enabled: boolean;
  log: (error: unknown) => void;
}) {
  let snapshot: UpdateSnapshot = { status: "idle" };
  let pending: PendingUpdate | null = null;
  let checked = false;
  const listeners = new Set<() => void>();

  function set(next: UpdateSnapshot) {
    snapshot = next;
    for (const listener of listeners) listener();
  }

  return {
    getSnapshot: (): UpdateSnapshot => snapshot,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    async checkAtLaunch(): Promise<void> {
      if (!enabled || checked) return;
      checked = true;
      try {
        pending = await ports.check();
      } catch (error) {
        log(error);
        return;
      }
      if (pending) set({ status: "available", version: pending.version });
    },

    async install(): Promise<void> {
      if (!pending || snapshot.status === "installing") return;
      const { version } = pending;
      set({ status: "installing", version });
      try {
        await pending.downloadAndInstall();
        await ports.relaunch();
      } catch (error) {
        log(error);
        set({ status: "failed", version, message: INSTALL_FAILED_MESSAGE });
      }
    },

    /** Hides the banner until the next launch. */
    dismiss() {
      pending = null;
      set({ status: "idle" });
    },
  };
}

export type Updates = ReturnType<typeof createUpdates>;

/** The real plugins. Loaded on demand, so a build without Tauri APIs never touches them. */
export const tauriUpdatePorts: UpdatePorts = {
  async check() {
    const { check } = await import("@tauri-apps/plugin-updater");
    return check();
  },
  async relaunch() {
    const { relaunch } = await import("@tauri-apps/plugin-process");
    await relaunch();
  },
};
