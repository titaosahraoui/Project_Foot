"use client";

import { useState } from "react";
import type { PitchOwnerAccount } from "@footconnect/shared";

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
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);

  async function copyPassword() {
    try {
      await navigator.clipboard.writeText(temporaryPassword);
      setCopied(true);
      setCopyFailed(false);
    } catch {
      setCopyFailed(true);
    }
  }

  return (
    <section
      aria-labelledby="temporary-password-heading"
      className="rounded-2xl border border-emerald-600/40 bg-emerald-950/20 p-6 space-y-4"
    >
      <div>
        <h2 id="temporary-password-heading" className="text-lg font-bold text-white">
          {heading ?? `${account.displayName} has an account`}
        </h2>
        <p className="text-sm text-on-surface-variant mt-1">{account.email}</p>
      </div>

      <div>
        <p className="text-xs font-semibold text-on-surface-variant mb-2">Temporary password</p>
        <code
          aria-label="Temporary password"
          className="block select-all rounded-xl border border-zinc-700 bg-layer-0 px-4 py-3 font-mono text-lg tracking-wider text-white"
        >
          {temporaryPassword}
        </code>
      </div>

      <p role="status" className="text-sm text-amber-400">
        {note}
      </p>

      {copyFailed && (
        <p role="alert" className="text-sm text-red-400">
          Copying failed. Select the password and copy it by hand.
        </p>
      )}

      <div className="flex flex-col gap-3 sm:flex-row">
        <button
          type="button"
          onClick={copyPassword}
          className="min-h-[44px] flex-1 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold uppercase tracking-wider text-white hover:bg-emerald-500 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          {copied ? "Copied" : "Copy password"}
        </button>
        <button
          type="button"
          onClick={onDone}
          className="min-h-[44px] flex-1 rounded-xl border border-zinc-700 px-4 py-2.5 text-sm font-semibold text-on-surface-variant hover:border-zinc-500 hover:text-white transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        >
          {doneLabel}
        </button>
      </div>
    </section>
  );
}
