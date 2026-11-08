import type { UserRole } from "@footconnect/shared";

export interface NavItem {
  label: string;
  href: string;
  icon: string;
}

export function canAccessAdmin(roles?: readonly UserRole[] | UserRole[]): boolean {
  if (!roles || roles.length === 0) return false;
  return roles.includes("ADMIN");
}

export function getOwnerNavItems(): NavItem[] {
  return [
    { label: "TODAY", href: "/", icon: "⚡" },
    { label: "REQUESTS", href: "/requests", icon: "📋" },
    { label: "SCHEDULE", href: "/schedule", icon: "📅" },
    { label: "PITCHES", href: "/pitches", icon: "🏟️" },
  ];
}

export function getAdminNavItems(roles?: readonly UserRole[] | UserRole[]): NavItem[] {
  if (!canAccessAdmin(roles)) return [];
  return [
    { label: "PITCH OWNERS", href: "/admin/pitch-owners", icon: "👥" },
    { label: "DISPUTES", href: "/admin/disputes", icon: "⚖️" },
  ];
}

export function isRouteActive(itemHref: string, currentPathname: string): boolean {
  if (itemHref === "/") return currentPathname === "/";
  if (itemHref === "/admin/disputes") {
    return (
      currentPathname.startsWith("/admin/disputes") ||
      currentPathname.startsWith("/admin/match-disputes")
    );
  }
  return currentPathname.startsWith(itemHref);
}
