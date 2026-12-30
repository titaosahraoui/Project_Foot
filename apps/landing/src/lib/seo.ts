import { messagesFor } from "@/i18n";
import type { Messages } from "@/i18n/en";
import {
  allRoutes,
  DEFAULT_LOCALE,
  LOCALES,
  pathFor,
  type Locale,
  type PageId,
  type PageTarget,
} from "./routes";

/**
 * What a page tells search engines and link previews: its title, description, share image, canonical
 * URL and the same page in the other languages. Prerendering writes this into each route's HTML.
 */
export type PageHead = {
  lang: Locale;
  title: string;
  description: string;
  /** Absolute URL of the page. `null` for a missing page and for one left out of search engines. */
  canonical: string | null;
  /** The same page in every language, plus `x-default` for the default language. */
  alternates: Array<{ hreflang: Locale | "x-default"; href: string }>;
  /** Absolute URL of the 1200×630 image shown when the page is shared. */
  image: string;
  indexable: boolean;
};

/** File names of the share images in `public/share/`: `<name>-<locale>.jpg`. */
const SHARE_IMAGE_NAMES: Record<PageId, string> = {
  home: "home",
  pitchOwners: "pitch-owners",
  privacy: "privacy",
  deleteAccount: "delete-account",
  join: "join",
};

export const SHARE_IMAGE_SIZE = { width: 1200, height: 630 };

/** Where each page's title and description live in the copy. A new page must add its own. */
const PAGE_META: Record<PageId, { title: keyof Messages["meta"]; description: keyof Messages["meta"] }> = {
  home: { title: "homeTitle", description: "homeDescription" },
  pitchOwners: { title: "pitchOwnersTitle", description: "pitchOwnersDescription" },
  privacy: { title: "privacyTitle", description: "privacyDescription" },
  deleteAccount: { title: "deleteAccountTitle", description: "deleteAccountDescription" },
  join: { title: "joinTitle", description: "joinDescription" },
};

/**
 * The Join page is only for people who were sent a Team link. It gets no canonical address either:
 * phones share a page by that address, and it would lose the Team code after the `#`.
 */
const isListed = (page: PageId) => page !== "join";

const OG_LOCALES: Record<Locale, string> = { fr: "fr_FR", en: "en_US" };

function absolute(siteUrl: string, path: string): string {
  return `${siteUrl.replace(/\/+$/, "")}${path}`;
}

/** The title and description of a page in a language. The client uses it to keep the tab title current. */
export function pageMeta({ route, locale }: PageTarget): { title: string; description: string } {
  const { meta } = messagesFor(locale);
  if (!route) return { title: meta.notFoundTitle, description: meta.notFoundDescription };
  const keys = PAGE_META[route.page];
  return { title: meta[keys.title], description: meta[keys.description] };
}

export function pageHead(target: PageTarget, siteUrl: string): PageHead {
  const { route, locale } = target;
  const sharePage: PageId = route?.page ?? "home";
  const listed = route && isListed(route.page) ? route : null;

  return {
    lang: locale,
    ...pageMeta(target),
    canonical: listed ? absolute(siteUrl, pathFor(listed.page, listed.locale)) : null,
    alternates: listed ? alternatesFor(listed.page, siteUrl) : [],
    image: absolute(siteUrl, `/share/${SHARE_IMAGE_NAMES[sharePage]}-${locale}.jpg`),
    indexable: listed !== null,
  };
}

function alternatesFor(page: PageId, siteUrl: string): PageHead["alternates"] {
  return [
    ...LOCALES.map((locale) => ({ hreflang: locale, href: absolute(siteUrl, pathFor(page, locale)) })),
    { hreflang: "x-default" as const, href: absolute(siteUrl, pathFor(page, DEFAULT_LOCALE)) },
  ];
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** The `<head>` tags for a page, as HTML. */
export function headHtml(head: PageHead): string {
  const title = escapeHtml(head.title);
  const description = escapeHtml(head.description);
  const image = escapeHtml(head.image);

  const tags = [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}" />`,
    head.indexable ? null : `<meta name="robots" content="noindex" />`,
    head.canonical ? `<link rel="canonical" href="${escapeHtml(head.canonical)}" />` : null,
    ...head.alternates.map(
      ({ hreflang, href }) =>
        `<link rel="alternate" hreflang="${hreflang}" href="${escapeHtml(href)}" />`,
    ),
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="FootConnect" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    head.canonical ? `<meta property="og:url" content="${escapeHtml(head.canonical)}" />` : null,
    `<meta property="og:locale" content="${OG_LOCALES[head.lang]}" />`,
    `<meta property="og:image" content="${image}" />`,
    `<meta property="og:image:width" content="${SHARE_IMAGE_SIZE.width}" />`,
    `<meta property="og:image:height" content="${SHARE_IMAGE_SIZE.height}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${title}" />`,
    `<meta name="twitter:description" content="${description}" />`,
    `<meta name="twitter:image" content="${image}" />`,
  ];
  return tags.filter((tag) => tag !== null).join("\n");
}

/** `sitemap.xml`: every listed route, each with its language alternates. */
export function sitemapXml(siteUrl: string): string {
  const routes = allRoutes().filter(({ page }) => isListed(page));
  const urls = routes.map(({ page, path }) => {
    const alternates = alternatesFor(page, siteUrl).map(
      ({ hreflang, href }) =>
        `    <xhtml:link rel="alternate" hreflang="${hreflang}" href="${escapeHtml(href)}" />`,
    );
    return [
      "  <url>",
      `    <loc>${escapeHtml(absolute(siteUrl, path))}</loc>`,
      ...alternates,
      "  </url>",
    ].join("\n");
  });

  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">`,
    ...urls,
    `</urlset>`,
    "",
  ].join("\n");
}

export function robotsTxt(siteUrl: string): string {
  return `User-agent: *\nAllow: /\n\nSitemap: ${absolute(siteUrl, "/sitemap.xml")}\n`;
}
