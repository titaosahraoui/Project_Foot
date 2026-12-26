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

export const windowState = createWindowState(appWindow);
