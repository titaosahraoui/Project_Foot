import { createUpdates, tauriUpdatePorts } from "./updates";

/**
 * The app's one update checker. Development builds never check: neither `tauri dev` nor a
 * `tauri build --debug` (the end-to-end suite's build), which have no release to update to.
 */
export const appUpdates = createUpdates({
  ports: tauriUpdatePorts,
  enabled: !import.meta.env.DEV && import.meta.env.TAURI_ENV_DEBUG !== "true",
  log: (error) => console.warn("Update check or install failed", error),
});
