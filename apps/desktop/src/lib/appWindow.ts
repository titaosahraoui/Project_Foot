import { getCurrentWindow } from "@tauri-apps/api/window";
import { createWindowState, type WindowPort } from "./windowState";

const tauriWindow = getCurrentWindow();

/** The app's one window. The only place that reaches the Tauri window API. */
export const appWindow: WindowPort = {
  minimize: () => tauriWindow.minimize(),
  toggleMaximize: () => tauriWindow.toggleMaximize(),
  close: () => tauriWindow.close(),
  isMaximized: () => tauriWindow.isMaximized(),
  onResized: (handler) => tauriWindow.onResized(handler),
};

/**
 * Whether the user is working in this window: false when it's minimised, hidden or behind another
 * one. A minimised window can still hold the focus, so both are read.
 */
export async function isWindowInFront(): Promise<boolean> {
  const [focused, minimized] = await Promise.all([tauriWindow.isFocused(), tauriWindow.isMinimized()]);
  return focused && !minimized;
}

/**
 * What closing the window does, whichever way it was asked: its own button, Alt+F4 or the taskbar.
 * While `hides` says so it goes to the tray; otherwise it is destroyed, which quits the app.
 */
export async function hideOnClose({
  hides,
  onHidden,
  onReopened,
}: {
  hides: () => boolean;
  onHidden: () => void;
  onReopened: () => void;
}) {
  let hidden = false;
  await tauriWindow.onCloseRequested(async (event) => {
    if (!hides()) return;
    event.preventDefault();
    hidden = true;
    await tauriWindow.hide();
    onHidden();
  });
  // Opening it, from the tray or by starting the app again, always gives it the focus.
  await tauriWindow.onFocusChanged(({ payload: focused }) => {
    if (!focused || !hidden) return;
    hidden = false;
    onReopened();
  });
}

export const windowState = createWindowState(appWindow);
