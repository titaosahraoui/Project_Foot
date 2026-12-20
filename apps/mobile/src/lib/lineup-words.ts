/** "4 matches", or "No matches yet" for a Player with no verified appearance. */
export function appearancesWords(n: number | undefined): string {
  if (!n) return "No matches yet";
  return `${n} ${n === 1 ? "match" : "matches"}`;
}
