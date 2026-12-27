/** Pages of the marketing site that the app opens in the browser. */

/** The privacy policy in English, the app's language. Null while this build has no site address. */
export function privacyPolicyUrl(siteUrl: string | undefined): string | null {
  const site = siteUrl?.trim().replace(/\/+$/, "");
  return site ? `${site}/en/privacy` : null;
}
