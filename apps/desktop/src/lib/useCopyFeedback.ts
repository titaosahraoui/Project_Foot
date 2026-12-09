import { useEffect, useRef, useState } from "react";

export type CopyState = "idle" | "copied" | "failed";

/**
 * Copies text to the clipboard and reports "copied" (or "failed").
 * Resets to "idle" after `ms`, or stays in the outcome state when `ms` is null.
 */
export function useCopyFeedback(ms: number | null = 3000) {
  const [state, setState] = useState<CopyState>("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy(text: string) {
    let next: CopyState = "copied";
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      next = "failed";
    }
    setState(next);
    clearTimeout(timer.current);
    if (ms !== null) {
      timer.current = setTimeout(() => setState("idle"), ms);
    }
  }
  return { state, copy };
}
