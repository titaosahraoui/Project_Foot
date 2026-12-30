/** Pages of the marketing site that the app links to, in English, the app's language. */

/** Null while this build has no site address. */
export function sitePage(siteUrl: string | undefined, page: string): string | null {
  const site = siteUrl?.trim().replace(/\/+$/, "");
  return site ? `${site}/en/${page}` : null;
}

export const privacyPolicyUrl = (siteUrl: string | undefined) => sitePage(siteUrl, "privacy");
