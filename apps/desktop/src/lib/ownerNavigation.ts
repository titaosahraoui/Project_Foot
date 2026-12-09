import type { UserRole, ViewerActionQueueResponse } from "@footconnect/shared";
import type { LinkProps } from "@tanstack/react-router";

/** A path the router knows, so a renamed route breaks the typecheck rather than a link. */
export type NavPath = NonNullable<LinkProps["to"]>;

export interface NavItem {
  label: string;
  to: NavPath;
  icon: string;
}

/** The Admin area is for Admins only (ADR 0002). The API's role checks are the real refusal. */
export function canAccessAdmin(roles?: readonly UserRole[]): boolean {
  return roles?.includes("ADMIN") ?? false;
}

export function getOwnerNavItems(): NavItem[] {
  return [
    { label: "TODAY", to: "/", icon: "⚡" },
    { label: "REQUESTS", to: "/requests", icon: "📋" },
    { label: "SCHEDULE", to: "/schedule", icon: "📅" },
    { label: "PITCHES", to: "/pitches", icon: "🏟️" },
  ];
}

export function getAdminNavItems(roles?: readonly UserRole[]): NavItem[] {
  if (!canAccessAdmin(roles)) return [];
  return [
    { label: "PITCH OWNERS", to: "/admin/pitch-owners", icon: "👥" },
    { label: "DISPUTES", to: "/admin/disputes", icon: "⚖️" },
  ];
}

/** The bottom bar has room for one Admin item: it opens Pitch Owners and covers the whole Admin area. */
export function getAdminBarItem(roles?: readonly UserRole[]): NavItem | null {
  return canAccessAdmin(roles) ? { label: "ADMIN", to: "/admin/pitch-owners", icon: "🛡️" } : null;
}

export function isAdminArea(currentPathname: string): boolean {
  return currentPathname.startsWith("/admin");
}

/**
 * Whether a navigation item is the current page. Today matches only itself; DISPUTES also covers
 * match result disputes; everything else matches its own path and the pages under it.
 */
export function isRouteActive(itemPath: string, currentPathname: string): boolean {
  if (itemPath === "/") return currentPathname === "/";
  if (itemPath === "/admin/disputes") {
    return currentPathname.startsWith("/admin/disputes") || currentPathname.startsWith("/admin/match-disputes");
  }
  return currentPathname.startsWith(itemPath);
}

/** The number on the REQUESTS item: Booking requests waiting for the Pitch Owner to confirm. */
export function requestsBadgeCount(queue: ViewerActionQueueResponse | undefined): number {
  if (!queue) return 0;
  return (
    queue.ownerConfirmationsPending?.length ??
    queue.items.filter((item) => item.type === "OWNER_CONFIRMATION").length
  );
}
