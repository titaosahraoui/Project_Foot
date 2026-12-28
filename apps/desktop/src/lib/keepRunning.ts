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
