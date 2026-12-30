import { pathFor } from "./routes";

/**
 * The files that let a Team link open the app directly. A phone fetches them from this site to check
 * that the app may answer for it. How to switch it on: `docs/operations/pilot-api.md`.
 */

/** The app's identifier in both stores (`apps/mobile/app.json`). */
const APP_ID = "com.footconnect.mobile";

const JOIN_PATHS = [pathFor("join", "fr"), pathFor("join", "en")];

type Env = Partial<Record<string, string | undefined>>;

/** What to write into the site for the phones configured so far. A phone without its value gets no file. */
export function appLinkFiles(env: Env): Array<{ file: string; content: string }> {
  const teamId = env.VITE_APPLE_TEAM_ID?.trim();
  const fingerprints = (env.VITE_ANDROID_FINGERPRINTS ?? "")
    .split(",")
    .map((fingerprint) => fingerprint.trim().toUpperCase())
    .filter(Boolean);
  const files: Array<{ file: string; content: string }> = [];

  if (teamId) {
    check("VITE_APPLE_TEAM_ID", teamId, /^[A-Z\d]{10}$/, "10 capital letters and digits");
    // "?*" is at least one character: without a code, the page has more to say than the app.
    const components = JOIN_PATHS.map((path) => ({ "/": path, "#": "?*" }));
    files.push({
      file: ".well-known/apple-app-site-association",
      content: JSON.stringify({
        applinks: { details: [{ appIDs: [`${teamId}.${APP_ID}`], components }] },
      }),
    });
  }

  if (fingerprints.length > 0) {
    for (const fingerprint of fingerprints) {
      check(
        "VITE_ANDROID_FINGERPRINTS",
        fingerprint,
        /^[\dA-F]{2}(:[\dA-F]{2}){31}$/,
        "SHA-256 fingerprints: 32 pairs separated by colons",
      );
    }
    files.push({
      file: ".well-known/assetlinks.json",
      content: JSON.stringify([
        {
          relation: ["delegate_permission/common.handle_all_urls"],
          target: {
            namespace: "android_app",
            package_name: APP_ID,
            sha256_cert_fingerprints: fingerprints,
          },
        },
      ]),
    });
  }

  return files;
}

/** Stops the build on a mistyped value: a phone would ignore the file without saying why. */
function check(name: string, value: string, pattern: RegExp, expected: string): void {
  if (!pattern.test(value)) throw new Error(`${name} has "${value}". It takes ${expected}.`);
}
