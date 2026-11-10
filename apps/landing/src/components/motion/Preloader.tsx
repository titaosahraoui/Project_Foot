import { marketing } from "@footconnect/ui";
import { useEffect, useRef, useState } from "react";

const { preloader: HOLD_MS, reveal: LIFT_MS } = marketing.motion.duration;

function delay(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => clearTimeout(timer));
  });
}

/**
 * The opening curtain. It holds while the display fonts load, so headlines are never revealed in a
 * fallback face, then lifts. `onLift` fires as the lift starts so the hero reveals underneath it.
 * Decorative: hidden from assistive technology, and never rendered with reduced motion.
 */
export function Preloader({ onLift }: { onLift: () => void }) {
  const [phase, setPhase] = useState<"holding" | "lifting" | "gone">("holding");
  const onLiftRef = useRef(onLift);
  useEffect(() => {
    onLiftRef.current = onLift;
  });

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    // Never wait on fonts for longer than twice the normal hold.
    const fonts = Promise.race([document.fonts.ready, delay(HOLD_MS * 2, signal)]);

    void Promise.all([delay(HOLD_MS, signal), fonts])
      .then(() => {
        if (signal.aborted) return;
        setPhase("lifting");
        onLiftRef.current();
        return delay(LIFT_MS, signal);
      })
      .then(() => {
        if (!signal.aborted) setPhase("gone");
      });

    return () => controller.abort();
  }, []);

  if (phase === "gone") return null;

  return (
    <div className={`preloader${phase === "lifting" ? " is-lifting" : ""}`} aria-hidden="true">
      <div className="preloader__brand">
        <img src="/logo-mark.svg" alt="" width={48} height={48} />
        <span>FootConnect</span>
      </div>
      <div className="preloader__bar">
        <span />
      </div>
    </div>
  );
}
