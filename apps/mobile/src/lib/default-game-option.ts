import type { GameOption, MatchFormat } from "@footconnect/shared";

const DEFAULT_DURATION_MINUTES = 60;

/** Until the full picker (#13): the cheapest 60-min option for the Format, else the first matching option. */
export function pickDefaultGameOption(
  options: readonly GameOption[],
  format: MatchFormat,
): GameOption | undefined {
  const matching = options.filter((o) => o.isActive && o.format === format);
  const sixty = matching
    .filter((o) => o.durationMinutes === DEFAULT_DURATION_MINUTES)
    .sort((a, b) => a.price.amountMinor - b.price.amountMinor);
  return sixty[0] ?? matching[0];
}
