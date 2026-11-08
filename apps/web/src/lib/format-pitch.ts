/**
 * Formats match formats (e.g. FIVE_A_SIDE -> 5v5)
 */
export function getFormatBadge(format?: string | null): string {
  switch (format) {
    case "FIVE_A_SIDE":
      return "5v5";
    case "SEVEN_A_SIDE":
      return "7v7";
    case "ELEVEN_A_SIDE":
      return "11v11";
    default:
      return format ?? "Match";
  }
}
