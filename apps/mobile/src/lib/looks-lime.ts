/**
 * True when a colour is lime or close to it: a high red and green with little blue, as in #c3f400,
 * and at least as much green as red, which leaves gold out.
 * Tests use it to hold the rule that lime is kept for the one primary action.
 */
export function looksLime(hex: string): boolean {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return g >= r && g > 170 && r > 120 && b < 120;
}
