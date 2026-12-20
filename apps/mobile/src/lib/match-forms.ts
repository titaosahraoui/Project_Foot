import type { FieldProblem, FormCheck } from "./form-problems";

/** The most goals a Team can be given on the score sheet. */
export const MAX_SCORE = 99;
const MAX_REASON = 500;

/** Both Teams' goals, each a whole number from 0 to 99. */
export function checkScore(v: {
  home: number;
  away: number;
}): FormCheck<{ homeScore: number; awayScore: number }> {
  const problems: FieldProblem[] = [];
  for (const field of ["home", "away"] as const) {
    const n = v[field];
    if (!Number.isInteger(n) || n < 0 || n > MAX_SCORE)
      problems.push({ field, message: "Enter 0 to 99." });
  }
  return problems.length > 0
    ? { ok: false, problems }
    : { ok: true, input: { homeScore: v.home, awayScore: v.away } };
}

/** The app's one reason check, for a score dispute and a Booking outcome dispute. */
export function checkDispute(reason: string): FormCheck<{ reason: string }> {
  const trimmed = reason.trim();
  if (trimmed.length === 0)
    return { ok: false, problems: [{ field: "reason", message: "Say what happened." }] };
  if (trimmed.length > MAX_REASON) {
    return { ok: false, problems: [{ field: "reason", message: "Use 500 characters or fewer." }] };
  }
  return { ok: true, input: { reason: trimmed } };
}

/** A score typed on the number pad: its digits only, an empty field as 0, at most 99. */
export function parseScoreText(text: string): number {
  const digits = text.replace(/\D/g, "");
  if (digits.length === 0) return 0;
  return Math.min(MAX_SCORE, Number.parseInt(digits, 10));
}
