/** "4 matches", or "No matches yet" for a Player with no verified appearance. */
export function appearancesWords(n: number | undefined): string {
  if (!n) return "No matches yet";
  return `${n} ${n === 1 ? "match" : "matches"}`;
}

/** Where a lineup stands: what's missing before it can be saved, or that it's complete. */
export function lineupProgress(v: {
  filled: number;
  needed: number;
  hasGoalkeeper: boolean;
  rosterSize: number;
}): { ready: boolean; text: string } {
  if (v.rosterSize < v.needed) {
    return { ready: false, text: `The Team has ${v.rosterSize} Players. This format needs ${v.needed}.` };
  }
  if (v.filled < v.needed) return { ready: false, text: `${v.filled} of ${v.needed} positions chosen.` };
  if (!v.hasGoalkeeper) return { ready: false, text: "Choose a goalkeeper." };
  return { ready: true, text: `All ${v.needed} positions chosen.` };
}
