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

/** A link that opens a WhatsApp chat with a prefilled message. */
export function whatsappUrl(number: string, message: string): string {
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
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
