/**
 * A Team's crest: initials on a shield coloured from the Team's id. The API sends no Team colours
 * or logos yet, so the colour is worked out here. A later logo replaces the initials inside the
 * same shape.
 */

/** Top and bottom of each crest's gradient. None is lime: lime is kept for the one primary action. */
export const CREST_COLORS = [
  ["#2b5f8a", "#173550"],
  ["#8a2b3c", "#4d1622"],
  ["#5e3f8f", "#33214f"],
  ["#2b7a6a", "#16443b"],
  ["#946022", "#4f3311"],
  ["#3f4f63", "#222c38"],
  ["#7a2b74", "#431640"],
  ["#2c6b38", "#173c1f"],
] as const;

function hash(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i += 1) h = (h * 31 + text.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** The same two colours for the same Team id, every time and on every screen. */
export function crestColors(teamId: string): readonly [string, string] {
  return CREST_COLORS[hash(teamId) % CREST_COLORS.length]!;
}

/**
 * An SVG gradient id for one drawn crest. Two crests of the same Team can be mounted at once, and
 * on web a gradient id is global to the page, so each drawn crest gets its own: `instance` is
 * what tells them apart (React's `useId`).
 */
export function crestGradientId(teamId: string, instance: string): string {
  return `crest-${hash(teamId)}-${instance.replace(/[^A-Za-z0-9_-]/g, "")}`;
}

const CLUB_WORDS = /^(FC|SC|CF|AC|AS|United|Sporting|Club)$/i;

/** One or two capital letters for a Team's name: "Atlas Algiers" is AA, "Hydra" is HY, "Real FC" is RF. */
export function teamInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  const significant = words.length > 2 ? words.filter((w) => !CLUB_WORDS.test(w)) : words;
  const use = significant.length > 0 ? significant : words;
  const letters = use.length >= 2 ? use[0]![0]! + use[1]![0]! : use[0]!.slice(0, 2);
  return letters.toUpperCase();
}
