import type { AuthUser } from "@footconnect/shared";

/** "Keep running when I close the window", in Settings. Kept on this PC, and on until turned off. */
export const KEEP_RUNNING_KEY = "footconnect.keepRunning";

type SettingsStorage = Pick<Storage, "getItem" | "setItem">;

export function readKeepRunning(storage: SettingsStorage): boolean {
  return storage.getItem(KEEP_RUNNING_KEY) !== "false";
}

export function writeKeepRunning(storage: SettingsStorage, keepRunning: boolean): void {
  storage.setItem(KEEP_RUNNING_KEY, String(keepRunning));
}

/**
 * Whether closing the window hides it in the tray instead of quitting. Only a Pitch Owner has a
 * reason to stay: Admins and a signed-out app get no Windows alerts.
 */
export function closingHides(user: AuthUser | null, keepRunning: boolean): boolean {
  return keepRunning && (user?.roles.includes("PITCH_OWNER") ?? false);
}

const TRAY_EXPLAINED_KEY = "footconnect.trayExplained";

/** The Windows alert for the first time the window is hidden, so nobody thinks the app has quit. */
export const STILL_RUNNING_ALERT = {
  title: "FootConnect is still running",
  body: "It stays next to the clock and tells you about new requests. To stop it, right-click its icon and choose Quit.",
};

/** True once on this PC: the first time the window is hidden. */
export function isFirstHide(storage: SettingsStorage): boolean {
  if (storage.getItem(TRAY_EXPLAINED_KEY) !== null) return false;
  storage.setItem(TRAY_EXPLAINED_KEY, "true");
  return true;
}
