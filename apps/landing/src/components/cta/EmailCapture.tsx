import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useI18n } from "@/i18n";
import { submitEmail, type SubmitResult } from "@/lib/emailCapture";

type Status = "idle" | "submitting" | SubmitResult;

/** The "coming soon to Algiers" form. It posts to the hosted form endpoint, never to the FootConnect API. */
export function EmailCapture({ endpoint }: { endpoint: string }) {
  const { locale, t } = useI18n();
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const inputId = useId();
  const messageId = useId();
  const successRef = useRef<HTMLParagraphElement>(null);

  // The form disappears on success: move focus to the confirmation so keyboard and screen-reader
  // users land on it instead of at the top of the page.
  useEffect(() => {
    if (status === "success") successRef.current?.focus();
  }, [status]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status === "submitting") return;
    setStatus("submitting");
    setStatus(await submitEmail({ endpoint, email, locale }));
  }

  if (status === "success") {
    return (
      <p
        ref={successRef}
        tabIndex={-1}
        className="email-capture__message email-capture__message--success"
        role="status"
      >
        {t.cta.success}
      </p>
    );
  }

  const failed = status === "invalid" || status === "error";

  return (
    // The endpoint is also the form's own address, so an email sent before this script runs, or without
    // it, still reaches the form service. Otherwise it would end up in the page's address.
    <form
      className="email-capture"
      action={endpoint}
      method="post"
      onSubmit={handleSubmit}
      noValidate
    >
      <input type="hidden" name="locale" value={locale} />
      <label className="visually-hidden" htmlFor={inputId}>
        {t.cta.emailLabel}
      </label>
      <div className="email-capture__row">
        <input
          id={inputId}
          className="email-capture__input"
          type="email"
          name="email"
          inputMode="email"
          autoComplete="email"
          required
          placeholder={t.cta.emailPlaceholder}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          aria-invalid={status === "invalid" ? true : undefined}
          aria-describedby={messageId}
        />
        <button className="button button--brand" type="submit" disabled={status === "submitting"}>
          {status === "submitting" ? t.cta.submitting : t.cta.submit}
        </button>
      </div>
      <p
        id={messageId}
        className={`email-capture__message${failed ? " email-capture__message--error" : ""}`}
        role={failed ? "alert" : undefined}
      >
        {status === "invalid" ? t.cta.invalid : status === "error" ? t.cta.error : t.cta.note}
      </p>
    </form>
  );
}
