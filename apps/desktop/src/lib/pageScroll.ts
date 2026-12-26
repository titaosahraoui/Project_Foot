/** As much of the panel as a page key moves, so a line or two stays in view. */
const PAGE_SHARE = 0.9;
const LINE_PX = 40;

/** Where a key moves the page panel, or null when the key does not scroll. */
export function pageScrollTarget(
  { key, shiftKey }: { key: string; shiftKey: boolean },
  { scrollTop, clientHeight, scrollHeight }: { scrollTop: number; clientHeight: number; scrollHeight: number },
): number | null {
  const end = Math.max(0, scrollHeight - clientHeight);
  const by = (distance: number) => Math.min(end, Math.max(0, scrollTop + distance));
  const page = clientHeight * PAGE_SHARE;
  switch (key) {
    case "PageDown":
      return by(page);
    case "PageUp":
      return by(-page);
    case " ":
      return by(shiftKey ? -page : page);
    case "ArrowDown":
      return by(LINE_PX);
    case "ArrowUp":
      return by(-LINE_PX);
    case "Home":
      return 0;
    case "End":
      return end;
    default:
      return null;
  }
}
