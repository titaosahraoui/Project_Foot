import type { Locale } from "./routes";

/**
 * Sends a "coming soon" email to the hosted form service (ADR 0003: never to the FootConnect API).
 * The request is plain JSON, which Formspree-style endpoints accept.
 */

/** `invalid`: the address is not an email, nothing was sent. `error`: the form service or the network failed. */
export type SubmitResult = "success" | "invalid" | "error";

/** Deliberately loose: one @, something on both sides, a dot in the domain. The form service has the last word. */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type FormFetch = (url: string, init: RequestInit) => Promise<{ ok: boolean }>;

type SubmitEmailInput = {
  endpoint: string;
  email: string;
  /** The language the visitor was reading, so the launch email can be sent in it. */
  locale: Locale;
  fetchFn?: FormFetch;
};

export async function submitEmail({
  endpoint,
  email,
  locale,
  fetchFn = fetch,
}: SubmitEmailInput): Promise<SubmitResult> {
  const address = email.trim();
  if (!EMAIL_PATTERN.test(address)) return "invalid";

  try {
    const response = await fetchFn(endpoint, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ email: address, locale }),
    });
    return response.ok ? "success" : "error";
  } catch {
    return "error";
  }
}
