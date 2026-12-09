import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { disputeResolutionErrorMessage, type ParseResult } from "@/lib/adminDisputes";
import { isStateConflict } from "@/lib/api";

interface UseDisputeResolutionOptions<TForm, TInput> {
  parse: (form: TForm) => ParseResult<TInput>;
  mutate: (input: TInput) => Promise<unknown>;
  invalidate: () => Promise<void>;
  successMessage: (input: TInput) => string;
  fallbackError: string;
  onSuccessReset: () => void;
  onResolved: (message: string) => void;
  onConflict: (message: string) => void;
  onFormInteraction: () => void;
}

/** Shared form submission, validation, conflict escalation, and cache invalidation for dispute forms. */
export function useDisputeResolution<TForm, TInput>(
  options: UseDisputeResolutionOptions<TForm, TInput>,
) {
  const [resolveError, setResolveError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: options.mutate,
    onSuccess: async (_data, variables) => {
      options.onSuccessReset();
      setResolveError(null);
      options.onResolved(options.successMessage(variables));
      await options.invalidate();
    },
    onError: async (error) => {
      const message = disputeResolutionErrorMessage(error, options.fallbackError);
      if (isStateConflict(error)) {
        // Queue-level notice survives when invalidation removes or transitions the active card.
        setResolveError(null);
        options.onConflict(message);
        await options.invalidate();
      } else {
        setResolveError(message);
      }
    },
  });

  function submit(event: FormEvent, form: TForm) {
    event.preventDefault();
    options.onFormInteraction();
    setResolveError(null);

    const parsed = options.parse(form);
    if (!parsed.ok) {
      setResolveError(parsed.error);
      return;
    }
    mutation.mutate(parsed.input);
  }

  return {
    resolveError,
    isPending: mutation.isPending,
    submit,
  };
}
