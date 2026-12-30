import { formatTeamCode, hasStatus, TEAM_CODE_NOT_WORKING, teamCodeSchema } from "@footconnect/shared";
import type { FormCheck } from "./form-problems";
import { sitePage } from "./site-links";

/** Team links (Spec 24): what a Captain shares, and the code a Player brings. No React and no API calls. */

/** The Join page with the Team's code, after a `#` so no server sees it. Null while the build has no site address. */
export function shareableLink(siteUrl: string | undefined, code: string): string | null {
  const page = sitePage(siteUrl, "join");
  return page && `${page}#${code}`;
}

/** What the phone's share sheet sends. */
export function shareWords(teamName: string, code: string, siteUrl: string | undefined): string {
  const link = shareableLink(siteUrl, code);
  const opening = `Join ${teamName} on FootConnect: `;
  const typed = `type the code ${formatTeamCode(code)} in the app.`;
  return link ? `${opening}${link}. Or ${typed}` : opening + typed;
}

/** The code of a Join link: the site's, in either language, or one that opens the app itself. */
export function teamCodeFromLink(text: string): string | null {
  const typed = /\/join\/?#([a-z\d-]+)/i.exec(text)?.[1];
  return teamCodeSchema.safeParse(typed).data ?? null;
}

/** A Team code as a Player typed it, or the link or message it came in (`shareWords`), pasted. */
export function checkTeamCode(typed: string): FormCheck<string> {
  const inMessage = /the code ([a-z\d]{4}-[a-z\d]{4})/i.exec(typed)?.[1];
  const code = teamCodeFromLink(typed) ?? teamCodeSchema.safeParse(inMessage ?? typed).data;
  if (code) return { ok: true, input: code };
  const message = typed.trim() ? TEAM_CODE_NOT_WORKING : "Enter a Team code like K7M4-QX9P.";
  return { ok: false, problems: [{ field: "code", message }] };
}

/** Why looking a code up, or joining with it, failed. */
export function teamCodeProblem(error: unknown): string {
  const status = hasStatus(error) ? error.status : null;
  if (status === 404) return TEAM_CODE_NOT_WORKING;
  if (status === 429) return "Too many tries. Wait a minute.";
  return "Check your connection and try again.";
}
