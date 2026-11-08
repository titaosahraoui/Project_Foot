"use client";

import { useState, type FormEvent } from "react";
import { ApiError } from "@footconnect/api-client";
import { createPitchOwnerSchema, type CreatePitchOwnerResponse } from "@footconnect/shared";
import { api } from "@/lib/api";
import { TemporaryPasswordReveal } from "./TemporaryPasswordReveal";

const inputClassName =
  "min-h-[44px] w-full rounded-xl border border-zinc-700 bg-transparent px-4 py-2.5 text-sm text-white placeholder-zinc-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500";

export function CreatePitchOwnerForm() {
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<CreatePitchOwnerResponse | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    const parsed = createPitchOwnerSchema.safeParse({ email, displayName });
    if (!parsed.success) {
      setError("Enter a valid email address and a display name.");
      return;
    }

    setSubmitting(true);
    try {
      setCreated(await api.createPitchOwner(parsed.data));
    } catch (submitError) {
      if (submitError instanceof ApiError && submitError.status === 409) {
        setError("An account already uses this email, so no Pitch Owner was created.");
      } else {
        setError(
          submitError instanceof Error
            ? submitError.message
            : "Could not create the Pitch Owner. Please try again.",
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (created) {
    return (
      <TemporaryPasswordReveal
        account={created.pitchOwner}
        temporaryPassword={created.temporaryPassword}
        onDone={() => {
          setCreated(null);
          setEmail("");
          setDisplayName("");
        }}
      />
    );
  }

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="rounded-2xl border border-zinc-800 bg-surface p-6 space-y-4"
    >
      <div>
        <label htmlFor="pitch-owner-email" className="block text-xs font-semibold text-on-surface-variant mb-1">
          Email address *
        </label>
        <input
          id="pitch-owner-email"
          name="email"
          type="email"
          autoComplete="off"
          spellCheck={false}
          required
          placeholder="owner@pitches.dz"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={inputClassName}
        />
      </div>

      <div>
        <label htmlFor="pitch-owner-display-name" className="block text-xs font-semibold text-on-surface-variant mb-1">
          Display name *
        </label>
        <input
          id="pitch-owner-display-name"
          name="displayName"
          type="text"
          autoComplete="off"
          required
          maxLength={50}
          placeholder="Nadia Owner"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          className={inputClassName}
        />
      </div>

      {error && (
        <div
          role="alert"
          aria-live="polite"
          className="rounded-xl border border-red-500/30 bg-red-950/40 p-4 text-sm font-medium text-red-400"
        >
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="min-h-[44px] w-full rounded-xl bg-emerald-600 py-3 text-sm font-bold uppercase tracking-wider text-white shadow-md hover:bg-emerald-500 transition-all disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
      >
        {submitting ? "Creating…" : "Create Pitch Owner"}
      </button>
    </form>
  );
}
