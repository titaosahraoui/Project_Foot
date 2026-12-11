/**
 * Whether the sidebar is expanded, kept across page changes and launches. Each owner page mounts its
 * own `OwnerShell`, so the sidebar's own state would reset on every navigation.
 */
export const SIDEBAR_OPEN_KEY = "footconnect.sidebar.open";

type SidebarStorage = Pick<Storage, "getItem" | "setItem">;

export function readSidebarOpen(storage: SidebarStorage): boolean {
  try {
    return storage.getItem(SIDEBAR_OPEN_KEY) !== "false";
  } catch {
    return true;
  }
}

export function writeSidebarOpen(storage: SidebarStorage, open: boolean): void {
  try {
    storage.setItem(SIDEBAR_OPEN_KEY, String(open));
  } catch {
    // The sidebar still works; it just opens expanded next time.
  }
}
