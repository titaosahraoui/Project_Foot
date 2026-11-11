import "lenis/dist/lenis.css";
import "@/styles/motion.css";

import { marketing } from "@footconnect/ui";
import Lenis from "lenis";
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { GrainOverlay } from "./GrainOverlay";
import { Preloader } from "./Preloader";

type Motion = {
  /** The visitor prefers reduced motion: simple fades only, nothing pinned or scrubbed. */
  reduced: boolean;
  /** The preloader has lifted, so reveals may start. */
  ready: boolean;
};

const MotionContext = createContext<Motion>({ reduced: true, ready: true });

export function useMotion(): Motion {
  return useContext(MotionContext);
}

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeToPreference(onChange: () => void): () => void {
  const query = window.matchMedia(REDUCED_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function prefersReducedMotion(): boolean {
  return window.matchMedia(REDUCED_QUERY).matches;
}

type Props = {
  /** Changes when the visitor navigates to another page, which resets the scroll position. */
  routeKey: string;
  children: ReactNode;
};

/**
 * The motion layer. It decides between full and reduced motion, publishes the choice as
 * `<html data-motion>` for the stylesheet, runs smooth scroll, and holds reveals until the preloader
 * has lifted. With reduced motion there is no smooth scroll and no preloader.
 *
 * The prerendered HTML is the full-motion page behind its preloader, because the server cannot know
 * the visitor's preference. A script in `index.html` sets `data-motion` before the first paint, and
 * the stylesheet hides the preloader unless that says "full".
 */
export function MotionProvider({ routeKey, children }: Props) {
  const reduced = useSyncExternalStore(subscribeToPreference, prefersReducedMotion, () => false);
  // The preloader plays once, on the first load, and only with full motion.
  const [preloader, setPreloader] = useState<"holding" | "lifted" | "skipped">("holding");
  useEffect(() => {
    if (reduced) setPreloader((state) => (state === "holding" ? "skipped" : state));
  }, [reduced]);
  const ready = preloader !== "holding" || reduced;
  const lenisRef = useRef<Lenis | null>(null);

  useLayoutEffect(() => {
    document.documentElement.dataset.motion = reduced ? "reduced" : "full";
  }, [reduced]);

  // Keep the page still behind the preloader.
  useLayoutEffect(() => {
    document.documentElement.toggleAttribute("data-preloading", !ready);
  }, [ready]);

  useEffect(() => {
    if (reduced || !ready) return;
    // Touch scrolling stays native (Lenis's default): only wheel and keyboard input are smoothed.
    const lenis = new Lenis({
      lerp: marketing.motion.scroll.lerp,
      autoRaf: true,
      anchors: true,
    });
    lenisRef.current = lenis;
    return () => {
      lenis.destroy();
      lenisRef.current = null;
    };
  }, [reduced, ready]);

  // A new page starts at the top, without Lenis easing back to the previous page's position.
  useEffect(() => {
    lenisRef.current?.scrollTo(0, { immediate: true, force: true });
  }, [routeKey]);

  const motion = useMemo(() => ({ reduced, ready }), [reduced, ready]);

  return (
    <MotionContext.Provider value={motion}>
      {children}
      <GrainOverlay />
      {preloader !== "skipped" && !reduced && <Preloader onLift={() => setPreloader("lifted")} />}
    </MotionContext.Provider>
  );
}
