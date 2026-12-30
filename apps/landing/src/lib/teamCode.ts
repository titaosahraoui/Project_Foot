/**
 * The Team code in a Team link: `/join#K7M4QX9P`. It sits after a `#` so that no server receives it,
 * and the browser is the only place that reads it.
 */

/**
 * The app's rules for a Team code (`teamCodeSchema` in `packages/shared`), repeated here because the
 * site imports nothing from there (ADR 0003): eight characters, and none that look alike.
 */
const TEAM_CODE = /^[34679ACDEFGHJKMNPQRTVWXY]{8}$/;

/** The code in the `#…` part of an address, or `null` when there is none. */
export function teamCodeFromHash(hash: string): string | null {
  // Stops at the first other character: some chat apps take the full stop after a link as part of it.
  const written = /^#([a-z\d-]+)/i.exec(hash)?.[1] ?? "";
  const code = written.replace(/-/g, "").toUpperCase();
  return TEAM_CODE.test(code) ? code : null;
}

/** A Team code as people read it: `K7M4-QX9P`. */
export function formatTeamCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

/** The address that opens the Team in our own builds of the app (`scheme` in `apps/mobile/app.json`). */
export function openAppUrl(code: string): string {
  return `footconnect://join#${code}`;
}
