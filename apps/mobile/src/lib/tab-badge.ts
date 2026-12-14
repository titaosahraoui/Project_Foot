/** The count a tab badge shows: nothing at 0, then the number, up to "99+". */
export function badgeText(count: number): string | undefined {
  if (count <= 0) return undefined;
  return count > 99 ? "99+" : String(count);
}

/** A tab's accessible name: its full label, plus its badge in words when it has one. */
export function tabAccessibilityLabel(label: string, count: number, noun: string): string {
  const badge = badgeText(count);
  return badge ? `${label}, ${badge} ${noun}` : label;
}
