import { useEffect, useState } from "react";

/** A save outcome for a Pitch tab: the success line clears itself after 4 seconds, an error stays. */
export function useSaveMessage() {
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!success) return;
    const timer = setTimeout(() => setSuccess(null), 4000);
    return () => clearTimeout(timer);
  }, [success]);

  return {
    success,
    error,
    clear() {
      setSuccess(null);
      setError(null);
    },
    succeed(message: string) {
      setError(null);
      setSuccess(message);
    },
    fail(message: string) {
      setSuccess(null);
      setError(message);
    },
  };
}
