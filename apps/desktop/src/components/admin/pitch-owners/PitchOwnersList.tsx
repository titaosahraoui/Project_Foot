import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ResetPitchOwnerPasswordResponse } from "@footconnect/shared";
import { Button } from "@/components/ui/button";
import { invalidateAdminPitchOwners } from "@/lib/adminQueries";
import { api } from "@/lib/api";
import { formatAlgiersMediumDate } from "@/lib/formatTime";
import { queryKeys } from "@/lib/queryKeys";
import { ErrorAlert } from "./ErrorAlert";
import { TemporaryPasswordReveal } from "./TemporaryPasswordReveal";

/** Every Pitch Owner, whether they still have to change their password, and a way to issue a new temporary one. */
export function PitchOwnersList() {
  const queryClient = useQueryClient();
  const { data, error: loadErrorValue, refetch } = useQuery({
    queryKey: queryKeys.adminPitchOwners(),
    queryFn: () => api.listPitchOwners(),
  });
  const owners = data?.pitchOwners ?? null;
  const loadError = loadErrorValue
    ? loadErrorValue instanceof Error
      ? loadErrorValue.message
      : "Could not load Pitch Owners."
    : null;

  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<ResetPitchOwnerPasswordResponse | null>(null);

  const resetMutation = useMutation({
    mutationFn: (ownerId: string) => api.resetPitchOwnerPassword(ownerId),
    onMutate: () => setResetError(null),
    onSuccess: (response) => {
      setRevealed(response);
      setConfirmingId(null);
      void invalidateAdminPitchOwners(queryClient);
    },
    onError: (error) => {
      setResetError(
        error instanceof Error ? error.message : "Could not issue a new temporary password.",
      );
    },
  });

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
      <ErrorAlert>
        {loadError}{" "}
        <button
          type="button"
          onClick={() => void refetch()}
          className="underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          Try again
        </button>
      </ErrorAlert>
    );
  }

  if (owners === null) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Loading Pitch Owners…
      </p>
    );
  }

  if (owners.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">No Pitch Owners yet. Create the first one.</p>
    );
  }

  const resettingId = resetMutation.isPending ? resetMutation.variables : null;

  return (
    <div className="space-y-3">
      {resetError && <ErrorAlert>{resetError}</ErrorAlert>}
      <ul className="divide-y divide-border rounded-2xl border border-border bg-card">
        {owners.map((owner) => {
          const confirming = confirmingId === owner.id;
          return (
            <li
              key={owner.id}
              className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="truncate font-semibold text-foreground">{owner.displayName}</p>
                <p className="truncate text-sm text-muted-foreground">{owner.email}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Created {formatAlgiersMediumDate(owner.createdAt)} ·{" "}
                  {owner.mustChangePassword ? (
                    <span className="font-semibold text-warning">Must change password</span>
                  ) : (
                    <span className="text-success">Password set by owner</span>
                  )}
                </p>
              </div>
              {confirming ? (
                <div className="flex flex-col gap-2 sm:items-end">
                  <p className="text-xs text-warning">
                    This signs {owner.displayName} out everywhere and replaces their password.
                  </p>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      size="lg"
                      disabled={resettingId === owner.id}
                      onClick={() => resetMutation.mutate(owner.id)}
                      className="min-h-11 font-bold"
                    >
                      {resettingId === owner.id ? "Issuing…" : "Issue password"}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="lg"
                      onClick={() => setConfirmingId(null)}
                      className="min-h-11 font-semibold"
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  aria-label={`New temporary password for ${owner.displayName}`}
                  onClick={() => {
                    setResetError(null);
                    setConfirmingId(owner.id);
                  }}
                  className="min-h-11 font-semibold"
                >
                  New temporary password
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
