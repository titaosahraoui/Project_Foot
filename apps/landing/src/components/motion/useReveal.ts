import { marketing } from "@footconnect/ui";
import { useEffect, useRef, useState, type RefObject } from "react";
import { useMotion } from "./MotionProvider";

/**
 * Reveals an element once, the first time enough of it is on screen. Reveals wait for the preloader.
 * The stylesheet decides what "revealed" looks like: a rise with full motion, a plain fade with reduced.
 */
export function useReveal<T extends Element>(): { ref: RefObject<T | null>; revealed: boolean } {
  const { ready } = useMotion();
  const ref = useRef<T>(null);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!ready || revealed || !element) return;

    // Enough is on screen when that share of the element shows, or, for an element taller than the
    // viewport (which can never show that share of itself), when it fills that share of the viewport.
    const share = marketing.motion.scroll.revealThreshold;
    const observer = new IntersectionObserver(
      (entries) => {
        const enough = entries.some(
          (entry) =>
            entry.isIntersecting &&
            (entry.intersectionRatio >= share ||
              entry.intersectionRect.height >= (entry.rootBounds?.height ?? 0) * share),
        );
        if (enough) setRevealed(true);
      },
      { threshold: [0, share / 4, share / 2, share] },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [ready, revealed]);

  return { ref, revealed };
}
