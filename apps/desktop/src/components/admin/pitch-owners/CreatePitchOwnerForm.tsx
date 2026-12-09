import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { CreatePitchOwnerDto, CreatePitchOwnerResponse } from "@footconnect/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createPitchOwnerErrorMessage, parseCreatePitchOwnerInput } from "@/lib/adminPitchOwners";
import { invalidateAdminPitchOwners } from "@/lib/adminQueries";
import { api } from "@/lib/api";
import { ErrorAlert } from "./ErrorAlert";
import { TemporaryPasswordReveal } from "./TemporaryPasswordReveal";

/** Creates a Pitch Owner account with a generated temporary password, then reveals it once. */
export function CreatePitchOwnerForm() {
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<CreatePitchOwnerResponse | null>(null);

  const createMutation = useMutation({
    mutationFn: (input: CreatePitchOwnerDto) => api.createPitchOwner(input),
    onSuccess: (response) => {
      setCreated(response);
      void invalidateAdminPitchOwners(queryClient);
    },
    onError: (submitError) => setError(createPitchOwnerErrorMessage(submitError)),
  });

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    const parsed = parseCreatePitchOwnerInput({ email, displayName });
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }

    createMutation.mutate(parsed.input);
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
      className="space-y-4 rounded-2xl border border-border bg-card p-6"
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="pitch-owner-email" className="text-xs text-muted-foreground">
          Email address *
        </Label>
        <Input
          id="pitch-owner-email"
          name="email"
          type="email"
          autoComplete="off"
          spellCheck={false}
          required
          placeholder="owner@pitches.dz"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="h-11"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="pitch-owner-display-name" className="text-xs text-muted-foreground">
          Display name *
        </Label>
        <Input
          id="pitch-owner-display-name"
          name="displayName"
          type="text"
          autoComplete="off"
          required
          maxLength={50}
          placeholder="Nadia Owner"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          className="h-11"
        />
      </div>

      {error && <ErrorAlert aria-live="polite">{error}</ErrorAlert>}

      <Button
        type="submit"
        size="lg"
        disabled={createMutation.isPending}
        className="min-h-11 w-full font-heading font-bold tracking-wider uppercase"
      >
        {createMutation.isPending ? "Creating…" : "Create Pitch Owner"}
      </Button>
    </form>
  );
}
