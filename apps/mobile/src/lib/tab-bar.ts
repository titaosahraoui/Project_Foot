import { badgeText } from "./tab-badge";

/** The four tabs, in order. Notifications is not one: it opens from the bell on Home. */
export const TABS = [
  { route: "Home", label: "Home", icon: "house" },
  { route: "Play", label: "Play", icon: "trophy" },
  { route: "Team", label: "Team", icon: "users" },
  { route: "Profile", label: "Profile", icon: "circle-user" },
] as const;

export type TabRoute = (typeof TABS)[number]["route"];
export type TabIcon = (typeof TABS)[number]["icon"];

/** The floating capsule's height and its gap above the home indicator. */
export const FLOATING_BAR_HEIGHT = 64;
export const FLOATING_BAR_GAP = 12;

/** The capsule sits this much closer to the screen's edge than the home indicator's safe area. */
export const HOME_INDICATOR_OFFSET = 10;

/** The tab for a route name. Looked up by name, never by position. */
export function tabFor(routeName: string): (typeof TABS)[number] | undefined {
  return TABS.find((tab) => tab.route === routeName);
}

/** Where the capsule's bottom edge sits above the screen's bottom edge. */
export function floatingBarBottom(bottomSafeArea: number): number {
  return Math.max(bottomSafeArea - HOME_INDICATOR_OFFSET, 0) + FLOATING_BAR_GAP;
}

/**
 * How far from the bottom of the screen the capsule's top edge sits, so every page can pad its
 * bottom by this and nothing ends up under the bar or the home indicator.
 */
export function floatingBarInset(bottomSafeArea: number): number {
  return FLOATING_BAR_HEIGHT + floatingBarBottom(bottomSafeArea);
}

/** The bell's accessible name: the unread count is read with it. */
export function bellAccessibilityLabel(unread: number): string {
  const count = badgeText(unread);
  return count ? `Notifications, ${count} unread` : "Notifications";
}
