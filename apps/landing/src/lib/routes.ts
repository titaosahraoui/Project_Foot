/**
 * Route and language resolution for the marketing site.
 * French is the default and lives at the root; English lives under `/en`.
 * There is no redirect based on browser language: a shared link always opens in the language it was shared in.
 */

export const LOCALES = ["fr", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "fr";

export const PAGES = ["home", "pitchOwners"] as const;
export type PageId = (typeof PAGES)[number];

export type Route = { locale: Locale; page: PageId };

const PAGE_SLUGS: Record<PageId, string> = {
  home: "",
  pitchOwners: "pitch-owners",
};

/** The canonical path of a page in a language, for example `/en/pitch-owners`. */
export function pathFor(page: PageId, locale: Locale): string {
  const segments = [locale === DEFAULT_LOCALE ? "" : locale, PAGE_SLUGS[page]].filter(Boolean);
  return `/${segments.join("/")}`;
}

/** Resolves a URL pathname to a route, or `null` when no page lives there. */
export function resolveRoute(pathname: string): Route | null {
  const segments = pathname
    .split("/")
    .filter(Boolean)
    .map((segment) => segment.toLowerCase());

  const first = segments[0];
  const hasLocalePrefix = first !== undefined && first !== DEFAULT_LOCALE && isLocale(first);
  const locale: Locale = hasLocalePrefix ? first : DEFAULT_LOCALE;
  const slug = (hasLocalePrefix ? segments.slice(1) : segments).join("/");

  const page = PAGES.find((candidate) => PAGE_SLUGS[candidate] === slug);
  return page ? { locale, page } : null;
}

/** The same page in another language: what the language switch links to. */
export function switchLocale(route: Route, locale: Locale): string {
  return pathFor(route.page, locale);
}

/** Every route the site serves, used for prerendering and the sitemap. */
export function allRoutes(): Array<Route & { path: string }> {
  return LOCALES.flatMap((locale) =>
    PAGES.map((page) => ({ locale, page, path: pathFor(page, locale) })),
  );
}

function isLocale(value: string): value is Locale {
  return (LOCALES as readonly string[]).includes(value);
}
