import { createUpdates, tauriUpdatePorts } from "./updates";

/** The app's one update checker. Development builds (`tauri dev`) never check. */
export const appUpdates = createUpdates({
  ports: tauriUpdatePorts,
  enabled: !import.meta.env.DEV,
  log: (error) => console.warn("Update check or install failed", error),
});
