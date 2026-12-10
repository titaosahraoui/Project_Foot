/** The Pitch page's tabs, in the order they are shown. */
export const PITCH_TABS = ["details", "game-options", "operating-hours-closures", "booking-settings"] as const;
export type PitchTab = (typeof PITCH_TABS)[number];

/**
 * The Pitch page's search params: the open tab. Unlike the dashboard this app replaced, switching tabs writes it
 * back to the URL, so a reload keeps the tab (parity inventory 9.4).
 */
export interface PitchSearch {
  tab?: PitchTab;
}

function isPitchTab(value: unknown): value is PitchTab {
  return typeof value === "string" && (PITCH_TABS as readonly string[]).includes(value);
}

/** `validateSearch` for `/pitches/$id`: keeps `tab` only when it is one of the four tabs. */
export function parsePitchSearch(search: Record<string, unknown>): PitchSearch {
  return isPitchTab(search.tab) ? { tab: search.tab } : {};
}
