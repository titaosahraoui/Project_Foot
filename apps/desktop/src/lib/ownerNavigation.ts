import type { TournamentProposal, UserRole, ViewerActionQueueResponse } from "@footconnect/shared";
import type { LinkProps } from "@tanstack/react-router";
import { proposalsToAnswer } from "./tournamentProposals";

/** A path the router knows, so a renamed route breaks the typecheck rather than a link. */
export type NavPath = NonNullable<LinkProps["to"]>;

/** Which icon a navigation item shows; `AppSidebar` maps each key to a lucide icon. */
export type NavIcon = "today" | "requests" | "schedule" | "tournaments" | "pitches" | "insights" | "pitch-owners" | "disputes";

export interface NavItem {
  label: string;
  to: NavPath;
  icon: NavIcon;
}

/** The Admin area is for Admins only (ADR 0002). The API's role checks are the real refusal. */
export function canAccessAdmin(roles?: readonly UserRole[]): boolean {
  return roles?.includes("ADMIN") ?? false;
}

/** Tournaments and Insights are for the Pitches' owner only: the API refuses an Admin (docs/design.md). */
export function isPitchOwner(roles?: readonly UserRole[]): boolean {
  return roles?.includes("PITCH_OWNER") ?? false;
}

export function getOwnerNavItems(roles?: readonly UserRole[]): NavItem[] {
  const isOwner = isPitchOwner(roles);
  return [
    { label: "Today", to: "/", icon: "today" },
    { label: "Requests", to: "/requests", icon: "requests" },
    { label: "Schedule", to: "/schedule", icon: "schedule" },
    ...(isOwner ? [{ label: "Tournaments", to: "/tournaments", icon: "tournaments" } as const] : []),
    { label: "Pitches", to: "/pitches", icon: "pitches" },
    ...(isOwner ? [{ label: "Insights", to: "/insights", icon: "insights" } as const] : []),
  ];
}

export function getAdminNavItems(roles?: readonly UserRole[]): NavItem[] {
  if (!canAccessAdmin(roles)) return [];
  return [
    { label: "Pitch Owners", to: "/admin/pitch-owners", icon: "pitch-owners" },
    { label: "Disputes", to: "/admin/disputes", icon: "disputes" },
  ];
}

/** The Role the account menu names. Each account holds exactly one (ADR 0002). */
export function roleLabel(roles?: readonly UserRole[]): "Admin" | "Pitch Owner" | null {
  if (roles?.includes("ADMIN")) return "Admin";
  if (roles?.includes("PITCH_OWNER")) return "Pitch Owner";
  return null;
}

/** The account menu's avatar letters: the first letters of the first and last names, upper case. */
export function accountInitials(displayName: string): string {
  const words = displayName.trim().split(/\s+/).filter(Boolean);
  const first = words[0]?.[0] ?? "";
  const last = words.length > 1 ? (words[words.length - 1]?.[0] ?? "") : "";
  return (first + last).toUpperCase();
}

/**
 * Whether a navigation item is the current page. Today matches only itself; Disputes also covers
 * match result disputes; everything else matches its own path and the pages under it.
 */
export function isRouteActive(itemPath: string, currentPathname: string): boolean {
  if (itemPath === "/") return currentPathname === "/";
  if (itemPath === "/admin/disputes") {
    return currentPathname.startsWith("/admin/disputes") || currentPathname.startsWith("/admin/match-disputes");
  }
  return currentPathname.startsWith(itemPath);
}

/** The list of requests itself. The pages under it, such as an offer, don't show what has just arrived. */
export const REQUESTS_PATH = "/requests" satisfies NavPath;

/** The number on the Requests item: Booking requests and tournament proposals waiting for the Pitch Owner's answer. */
export function requestsBadgeCount(queue: ViewerActionQueueResponse | undefined, proposals?: readonly TournamentProposal[]): number {
  const bookings = queue?.ownerConfirmationsPending ?? queue?.items.filter((item) => item.type === "OWNER_CONFIRMATION") ?? [];
  return bookings.length + proposalsToAnswer(proposals).length;
}
