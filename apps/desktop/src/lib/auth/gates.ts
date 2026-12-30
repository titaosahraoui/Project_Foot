import type { AuthUser } from "@footconnect/shared";

/**
 * Where a route's `beforeLoad` sends the user, or null to let them through. These gates are for
 * the user's convenience only: the API's role checks are what refuse access (ADR 0002).
 */
export type GateRedirect =
  | { to: "/login"; search: { redirect?: string } }
  | { to: "/change-password" }
  | { to: "/" };

const CHANGE_PASSWORD_PATH = "/change-password";

/** Every page behind sign-in: a session, then a permanent password. */
export function sessionGate(user: AuthUser | null, href: string): GateRedirect | null {
  if (!user) return { to: "/login", search: href === "/" ? {} : { redirect: href } };
  const path = href.split(/[?#]/)[0];
  if (user.mustChangePassword && path !== CHANGE_PASSWORD_PATH) return { to: CHANGE_PASSWORD_PATH };
  return null;
}

/** The Admin area. Pitch Owners are sent home. */
export function adminGate(user: AuthUser): GateRedirect | null {
  return user.roles.includes("ADMIN") ? null : { to: "/" };
}

/** Insights and Tournaments are for Pitch Owners only: the API refuses an Admin, who is sent home. */
export function pitchOwnerGate(user: AuthUser): GateRedirect | null {
  return user.roles.includes("PITCH_OWNER") ? null : { to: "/" };
}

/** Where to go after signing in: the remembered page if it is a path inside the app, else home. */
export function afterSignIn(redirect: string | undefined): string {
  if (!redirect || !redirect.startsWith("/") || redirect.startsWith("//")) return "/";
  return redirect;
}
