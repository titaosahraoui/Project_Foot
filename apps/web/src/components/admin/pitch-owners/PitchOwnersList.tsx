"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { PitchOwnerAccount, ResetPitchOwnerPasswordResponse } from "@footconnect/shared";
import { api } from "@/lib/api";
import { TemporaryPasswordReveal } from "./TemporaryPasswordReveal";

const dateFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" });

const alertClassName =
  "rounded-xl border border-red-500/30 bg-red-950/40 p-4 text-sm font-medium text-red-400";

/** Every Pitch Owner, whether they still have to change their password, and a way to issue a new temporary one. */
export function PitchOwnersList() {
  const { data, error: loadErrorValue, refetch } = useQuery({
    queryKey: ["admin-pitch-owners"],
    queryFn: () => api.listPitchOwners(),
  });
  const owners = data?.pitchOwners ?? null;
  const loadError = loadErrorValue
    ? loadErrorValue instanceof Error
      ? loadErrorValue.message
      : "Could not load Pitch Owners."
    : null;
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [resettingId, setResettingId] = useState<string | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<ResetPitchOwnerPasswordResponse | null>(null);

  async function reset(owner: PitchOwnerAccount) {
    setResetError(null);
    setResettingId(owner.id);
    try {
      setRevealed(await api.resetPitchOwnerPassword(owner.id));
      setConfirmingId(null);
      void refetch();
    } catch (error) {
      setResetError(
        error instanceof Error ? error.message : "Could not issue a new temporary password.",
      );
    } finally {
      setResettingId(null);
    }
  }

  if (revealed) {
    return (
      <TemporaryPasswordReveal
        account={revealed.pitchOwner}
        temporaryPassword={revealed.temporaryPassword}
        heading={`New temporary password for ${revealed.pitchOwner.displayName}`}
        note="Shown once. Copy it now and pass it to the owner by phone or WhatsApp. They are signed out everywhere and must choose a new password at next sign-in."
        doneLabel="Back to Pitch Owners"
        onDone={() => setRevealed(null)}
      />
    );
  }

  if (loadError) {
    return (
      <div role="alert" className={alertClassName}>
        {loadError}{" "}
        <button
          type="button"
          onClick={() => void refetch()}
          className="underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300"
        >
          Try again
        </button>
      </div>
    );
  }

  if (owners === null) {
    return (
      <p role="status" className="text-sm text-on-surface-variant">
        Loading Pitch Owners…
      </p>
    );
  }

  if (owners.length === 0) {
    return <p className="text-sm text-on-surface-variant">No Pitch Owners yet. Create the first one.</p>;
  }

  return (
    <div className="space-y-3">
      {resetError && (
        <div role="alert" className={alertClassName}>
          {resetError}
        </div>
      )}
      <ul className="divide-y divide-zinc-800 rounded-2xl border border-zinc-800 bg-surface">
        {owners.map((owner) => {
          const confirming = confirmingId === owner.id;
          return (
            <li
              key={owner.id}
              className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="truncate font-semibold text-white">{owner.displayName}</p>
                <p className="truncate text-sm text-on-surface-variant">{owner.email}</p>
                <p className="mt-1 text-xs text-outline">
                  Created {dateFormat.format(new Date(owner.createdAt))} ·{" "}
                  {owner.mustChangePassword ? (
                    <span className="font-semibold text-amber-400">Must change password</span>
                  ) : (
                    <span className="text-emerald-400">Password set by owner</span>
                  )}
                </p>
              </div>
              {confirming ? (
                <div className="flex flex-col gap-2 sm:items-end">
                  <p className="text-xs text-amber-400">
                    This signs {owner.displayName} out everywhere and replaces their password.
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={resettingId === owner.id}
                      onClick={() => void reset(owner)}
                      className="min-h-[44px] rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-500 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    >
                      {resettingId === owner.id ? "Issuing…" : "Issue password"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmingId(null)}
                      className="min-h-[44px] rounded-xl border border-zinc-700 px-4 py-2 text-sm font-semibold text-on-surface-variant hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  aria-label={`New temporary password for ${owner.displayName}`}
                  onClick={() => {
                    setResetError(null);
                    setConfirmingId(owner.id);
                  }}
                  className="min-h-[44px] rounded-xl border border-zinc-700 px-4 py-2 text-sm font-semibold text-on-surface-variant hover:border-zinc-500 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  New temporary password
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
