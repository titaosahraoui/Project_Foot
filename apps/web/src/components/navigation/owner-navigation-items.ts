export interface NavItem {
  label: string;
  href: string;
  icon: string;
}

export function canAccessAdmin(roles?: string[]): boolean {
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

export function getAdminNavItems(roles?: string[]): NavItem[] {
  if (!canAccessAdmin(roles)) return [];
  return [
    { label: "PITCH OWNERS", href: "/admin/pitch-owners", icon: "👥" },
    { label: "DISPUTES", href: "/admin/disputes", icon: "⚖️" },
  ];
}
