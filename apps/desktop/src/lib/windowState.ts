/** The Tauri window calls, passed in so the rules are tested without Tauri. */
export interface WindowPort {
  minimize(): Promise<void>;
  toggleMaximize(): Promise<void>;
  close(): Promise<void>;
  isMaximized(): Promise<boolean>;
  onResized(handler: () => void): Promise<() => void>;
}

/**
 * Whether the window is maximized, for the middle window button. Read at creation and after every
 * resize, because Windows also changes it without the button (snap, Win + arrow, double-click).
 */
export function createWindowState(port: WindowPort) {
  let maximized = false;
  let latestRead = 0;
  const listeners = new Set<() => void>();

  async function read() {
    const thisRead = ++latestRead;
    const answer = await port.isMaximized().catch(() => maximized);
    // A snap fires several resizes: only the newest answer counts.
    if (thisRead !== latestRead || answer === maximized) return;
    maximized = answer;
    for (const listener of listeners) listener();
  }

  // Lives as long as the window, so it never unsubscribes.
  port.onResized(() => void read()).catch(() => undefined);
  void read();

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => maximized,
  };
}
