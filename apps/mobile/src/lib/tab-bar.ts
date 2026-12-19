import { badgeText } from "./tab-badge";

/** The four tabs, in order. Notifications is not one: it opens from the bell on Home. */
export const TABS = [
  { route: "Home", label: "Home", icon: "house" },
  { route: "Play", label: "Play", icon: "trophy" },
  { route: "Team", label: "Team", icon: "users" },
  { route: "Profile", label: "Profile", icon: "circle-user" },
] as const;

export type TabRoute = (typeof TABS)[number]["route"];

/** The floating capsule's height and its gap above the home indicator. */
export const FLOATING_BAR_HEIGHT = 64;
export const FLOATING_BAR_GAP = 12;

/**
 * How far from the bottom of the screen the capsule's top edge sits, so every page can pad its
 * bottom by this and nothing ends up under the bar or the home indicator.
 */
export function floatingBarInset(bottomSafeArea: number): number {
  return FLOATING_BAR_HEIGHT + FLOATING_BAR_GAP + Math.max(0, bottomSafeArea - 10);
}

/** The bell's accessible name: the unread count is read with it. */
export function bellAccessibilityLabel(unread: number): string {
  const count = badgeText(unread);
  return count ? `Notifications, ${count} unread` : "Notifications";
}
