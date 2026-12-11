import { useRef, useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { CreatePitchOwnerDto, CreatePitchOwnerResponse } from "@footconnect/shared";
import { FormErrorSummary } from "@/components/forms/FormErrorSummary";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { checkCreatePitchOwner, createPitchOwnerErrorMessage } from "@/lib/adminPitchOwners";
import { invalidateAdminPitchOwners } from "@/lib/adminQueries";
import { api } from "@/lib/api";
import { problemFor, type FieldProblem } from "@/lib/formProblems";
import { TemporaryPasswordReveal } from "./TemporaryPasswordReveal";

/** Creates a Pitch Owner account with a generated temporary password, then reveals it once. */
export function CreatePitchOwnerForm() {
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [attempted, setAttempted] = useState(false);
  const [created, setCreated] = useState<CreatePitchOwnerResponse | null>(null);
  const summaryRef = useRef<HTMLDivElement>(null);

  const check = checkCreatePitchOwner({ email, displayName });
  const problems: readonly FieldProblem[] = attempted && !check.ok ? check.problems : [];
  const emailProblem = problemFor(problems, "owner-email");
  const nameProblem = problemFor(problems, "owner-display-name");

  const createMutation = useMutation({
    mutationFn: (input: CreatePitchOwnerDto) => api.createPitchOwner(input),
    onSuccess: (response) => {
      setCreated(response);
      void invalidateAdminPitchOwners(queryClient);
    },
  });

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setAttempted(true);
    createMutation.reset();
    if (!check.ok) {
      if (check.problems.length > 1) requestAnimationFrame(() => summaryRef.current?.focus());
      else document.getElementById(check.problems[0]?.field ?? "")?.focus();
      return;
    }
    createMutation.mutate(check.input);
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
          setAttempted(false);
        }}
      />
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5 rounded-xl border border-border p-6">
      <FormErrorSummary ref={summaryRef} problems={problems} action="create this Pitch Owner" />

      <FieldGroup>
        <Field data-invalid={!!emailProblem}>
          <FieldLabel htmlFor="owner-email">Email address</FieldLabel>
          <Input
            id="owner-email"
            name="email"
            type="email"
            autoComplete="off"
            spellCheck={false}
            placeholder="owner@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={!!emailProblem}
            aria-describedby={emailProblem ? "owner-email-error" : undefined}
          />
          {emailProblem && <FieldError id="owner-email-error">{emailProblem}</FieldError>}
        </Field>

        <Field data-invalid={!!nameProblem}>
          <FieldLabel htmlFor="owner-display-name">Display name</FieldLabel>
          <Input
            id="owner-display-name"
            name="displayName"
            type="text"
            autoComplete="off"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            aria-invalid={!!nameProblem}
            aria-describedby={nameProblem ? "owner-display-name-error" : "owner-display-name-help"}
          />
          {nameProblem ? (
            <FieldError id="owner-display-name-error">{nameProblem}</FieldError>
          ) : (
            <FieldDescription id="owner-display-name-help">Up to 50 characters.</FieldDescription>
          )}
        </Field>
      </FieldGroup>

      {createMutation.isError && (
        <Alert variant="destructive">
          <AlertDescription>{createPitchOwnerErrorMessage(createMutation.error)}</AlertDescription>
        </Alert>
      )}

      <Button type="submit" className="h-10 self-start" disabled={createMutation.isPending}>
        {createMutation.isPending ? "Creating" : "Create Pitch Owner"}
      </Button>
    </form>
  );
}
