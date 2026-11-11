/**
 * Launch settings, read from `VITE_*` environment variables (see `.env.example`).
 * Nothing here is secret: every value ships in the browser bundle.
 */

export type SiteConfig = {
  /** True once the Player app is in the stores: the Player call to action shows store badges. */
  appLive: boolean;
  appStoreUrl: string | null;
  playStoreUrl: string | null;
  /** Hosted form endpoint that receives "coming soon" emails. */
  formEndpoint: string | null;
  /** Pitch Owner contact, international format, digits only. */
  whatsappNumber: string | null;
  contactEmail: string | null;
};

type Env = Partial<Record<string, string | undefined>>;

export function readConfig(env: Env): SiteConfig {
  return {
    appLive: text(env.VITE_APP_LIVE)?.toLowerCase() === "true",
    appStoreUrl: text(env.VITE_APP_STORE_URL),
    playStoreUrl: text(env.VITE_PLAY_STORE_URL),
    formEndpoint: text(env.VITE_FORM_ENDPOINT),
    whatsappNumber: digits(env.VITE_WHATSAPP_NUMBER),
    contactEmail: text(env.VITE_CONTACT_EMAIL),
  };
}

const LOCAL_SITE_URL = "http://localhost:3100";

/**
 * The public address of the site, without a trailing slash. Canonical links, share images and the
 * sitemap need absolute URLs. Until a domain is configured in `VITE_SITE_URL`, a Vercel build uses
 * the project's production domain, which Vercel provides as `VERCEL_PROJECT_PRODUCTION_URL`.
 */
export function siteUrl(env: Env): string {
  const configured = text(env.VITE_SITE_URL);
  if (configured) return configured.replace(/\/+$/, "");
  const vercelDomain = text(env.VERCEL_PROJECT_PRODUCTION_URL);
  return vercelDomain ? `https://${vercelDomain}` : LOCAL_SITE_URL;
}

/** A link that opens a WhatsApp chat with a prefilled message. */
export function whatsappUrl(number: string, message: string): string {
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}

export type ContactLink = { channel: "whatsapp" | "email"; href: string };

/**
 * How a Pitch Owner reaches FootConnect to request an account, most preferred first: WhatsApp, then
 * email. A channel that is not configured is left out, so the first link is always the primary one.
 */
export function ownerContactLinks(
  config: SiteConfig,
  prefill: { message: string; subject: string },
): ContactLink[] {
  const { whatsappNumber, contactEmail } = config;
  const links: ContactLink[] = [];
  if (whatsappNumber) {
    links.push({ channel: "whatsapp", href: whatsappUrl(whatsappNumber, prefill.message) });
  }
  if (contactEmail) {
    links.push({
      channel: "email",
      href: `mailto:${contactEmail}?subject=${encodeURIComponent(prefill.subject)}`,
    });
  }
  return links;
}

function text(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function digits(value: string | undefined): string | null {
  const onlyDigits = value?.replace(/\D/g, "");
  return onlyDigits ? onlyDigits : null;
}

/**
 * What the Player call to action shows: store badges once the app is live and has at least one store
 * link, otherwise the "coming soon" email capture, or just the announcement when no form endpoint is set.
 */
export type PlayerCta =
  | { kind: "stores"; appStoreUrl: string | null; playStoreUrl: string | null }
  | { kind: "emailCapture"; endpoint: string }
  | { kind: "comingSoon" };

export function playerCta(config: SiteConfig): PlayerCta {
  const { appLive, appStoreUrl, playStoreUrl, formEndpoint } = config;
  if (appLive && (appStoreUrl || playStoreUrl)) {
    return { kind: "stores", appStoreUrl, playStoreUrl };
  }
  return formEndpoint ? { kind: "emailCapture", endpoint: formEndpoint } : { kind: "comingSoon" };
}

/** The settings this build was made with. */
export const siteConfig: SiteConfig = readConfig(import.meta.env);
