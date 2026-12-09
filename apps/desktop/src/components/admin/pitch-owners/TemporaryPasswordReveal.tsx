import type { PitchOwnerAccount } from "@footconnect/shared";
import { Button } from "@/components/ui/button";
import { useCopyFeedback } from "@/lib/useCopyFeedback";
import { ErrorAlert } from "./ErrorAlert";

interface TemporaryPasswordRevealProps {
  account: PitchOwnerAccount;
  temporaryPassword: string;
  /** Clears the password from the screen. It is never shown again after this. */
  onDone: () => void;
  /** Heading above the password. Defaults to the account-created wording. */
  heading?: string;
  /** Label of the button that clears the password. */
  doneLabel?: string;
  /** What the Admin should tell the owner. */
  note?: string;
}

/**
 * The temporary password, shown once. It lives only in this component's state, so leaving the
 * page or pressing "Create another" removes it from the screen.
 */
export function TemporaryPasswordReveal({
  account,
  temporaryPassword,
  onDone,
  heading,
  doneLabel = "Create another Pitch Owner",
  note = "Shown once. Copy it now and pass it to the owner by phone or WhatsApp. The owner must choose a new password at first sign-in.",
}: TemporaryPasswordRevealProps) {
  // Keep the outcome visible until the Admin dismisses the card so a copy failure alert stays on screen.
  const copy = useCopyFeedback(null);

  return (
    <section
      aria-labelledby="temporary-password-heading"
      className="space-y-4 rounded-2xl border border-success/40 bg-success/10 p-6"
    >
      <div>
        <h2 id="temporary-password-heading" className="font-heading text-lg font-bold text-foreground">
          {heading ?? `${account.displayName} has an account`}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">{account.email}</p>
      </div>

      <div>
        <p className="mb-2 text-xs font-semibold text-muted-foreground">Temporary password</p>
        <code
          aria-label="Temporary password"
          className="block select-all rounded-xl border border-border bg-background px-4 py-3 font-mono text-lg tracking-wider text-foreground"
        >
          {temporaryPassword}
        </code>
      </div>

      <p role="status" className="text-sm text-warning">
        {note}
      </p>

      {copy.state === "failed" && (
        <ErrorAlert>Copying failed. Select the password and copy it by hand.</ErrorAlert>
      )}

      <div className="flex flex-col gap-3 sm:flex-row">
        <Button
          type="button"
          size="lg"
          onClick={() => void copy.copy(temporaryPassword)}
          className="min-h-11 flex-1 font-heading font-bold tracking-wider uppercase"
        >
          {copy.state === "copied" ? "Copied" : "Copy password"}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="lg"
          onClick={onDone}
          className="min-h-11 flex-1 font-semibold"
        >
          {doneLabel}
        </Button>
      </div>
    </section>
  );
}
