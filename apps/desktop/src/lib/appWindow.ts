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

export const windowState = createWindowState(appWindow);
