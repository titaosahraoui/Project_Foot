import "@/styles/scene.css";

import {
  Component,
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { useMotion } from "@/components/motion/MotionProvider";
import { documentBox, subscribeScroll } from "@/components/motion/scrollFrame";
import { sceneMode, sceneOverride, type SceneMode } from "@/lib/deviceCapability";
import { pinProgress, sceneAt, viewProgress, type Box } from "@/lib/scrollProgress";
import { readDeviceHints } from "./deviceSignals";

// three.js and the scene are a separate chunk, fetched only by devices that will render them.
const PitchCanvas = lazy(() => import("./PitchCanvas"));

/**
 * The scenes, in scroll order. Each has still images in `public/scenes/`, captured from the 3D scene:
 * `<scene>-960.webp` and `<scene>-1920.webp` (16:9) and `<scene>-portrait-720.webp` (9:16).
 */
const SCENES = ["kickoff", "opponents", "booking", "verify", "elo"] as const;

function Still({ scene, active, first }: { scene: string; active: boolean; first: boolean }) {
  return (
    <picture>
      <source media="(orientation: portrait)" srcSet={`/scenes/${scene}-portrait-720.webp`} />
      <img
        className={`pitch-backdrop__still${active ? " is-active" : ""}`}
        src={`/scenes/${scene}-960.webp`}
        srcSet={`/scenes/${scene}-960.webp 960w, /scenes/${scene}-1920.webp 1920w`}
        sizes="100vw"
        alt=""
        decoding="async"
        // The first still is the largest thing on the first screen: fetch it ahead of everything else.
        fetchPriority={first ? "high" : "auto"}
      />
    </picture>
  );
}

/** Falls back to the lightweight path if the 3D chunk fails to load or the scene throws. */
class SceneBoundary extends Component<{ onError: () => void; children: ReactNode }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch() {
    this.props.onError();
  }

  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** Whether the element is near the viewport and the tab is showing: the only time worth rendering. */
function useOnScreen(ref: RefObject<Element | null>): boolean {
  const [intersecting, setIntersecting] = useState(true);
  const [tabVisible, setTabVisible] = useState(true);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new IntersectionObserver((entries) => {
      const latest = entries[entries.length - 1];
      if (latest) setIntersecting(latest.isIntersecting);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);

  useEffect(() => {
    const onChange = () => setTabVisible(document.visibilityState === "visible");
    onChange();
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, []);

  return intersecting && tabVisible;
}

type Props = {
  /** `id` of the section whose scroll moves through the scenes. */
  trackId: string;
};

/**
 * The floodlit Pitch behind the hero and the loop. It fills its parent and stays in view while the
 * parent scrolls past, moving through one scene per loop step. Capable devices get the live 3D
 * scene; without WebGL, on a low-power device or with reduced motion, still images of the same
 * scenes cross-fade instead. Decorative: the loop's own copy says everything the scenes show.
 */
export function PitchBackdrop({ trackId }: Props) {
  const { reduced } = useMotion();
  // The device is read after the page mounts: the prerendered HTML cannot know it, so until then
  // the backdrop is the first still alone, which both paths start from.
  const [device, setDevice] = useState<{
    hints: ReturnType<typeof readDeviceHints>;
    override: SceneMode | null;
  } | null>(null);
  useEffect(() => {
    setDevice({ hints: readDeviceHints(), override: sceneOverride(window.location.search) });
  }, []);
  const [failed, setFailed] = useState(false);
  const [canvasReady, setCanvasReady] = useState(false);
  const mode: SceneMode | null = !device
    ? null
    : failed
      ? "light"
      : sceneMode({ ...device.hints, reducedMotion: reduced }, device.override);

  const rootRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef(0);
  const [activeScene, setActiveScene] = useState(0);
  // Stills load one scene ahead of the scroll, not all at once.
  const [furthestScene, setFurthestScene] = useState(0);
  const onScreen = useOnScreen(rootRef);

  useEffect(() => {
    let box: Box = { top: 0, height: 0 };
    let pinned = false;

    return subscribeScroll({
      measure() {
        const track = document.getElementById(trackId);
        if (!track) return;
        box = documentBox(track);
        // The loop pins only with full motion on a tall enough viewport; otherwise it is a plain
        // list, and the scenes follow it across the viewport instead.
        const stage = track.firstElementChild;
        pinned = stage !== null && getComputedStyle(stage).position === "sticky";
      },
      update(frame) {
        const progress = pinned ? pinProgress(box, frame) : viewProgress(box, frame);
        progressRef.current = progress;
        const scene = sceneAt(progress, SCENES.length);
        setActiveScene(scene);
        setFurthestScene((furthest) => Math.max(furthest, scene));
      },
    });
  }, [trackId]);

  const live = mode === "full";
  // With the 3D scene, the first still is the poster the canvas fades in over.
  const stills = SCENES.slice(0, mode === "light" ? furthestScene + 2 : 1);

  return (
    <div ref={rootRef} className="pitch-backdrop" data-scene-mode={mode ?? undefined} aria-hidden="true">
      <div className="pitch-backdrop__stage">
        {stills.map((scene, index) => (
          <Still
            key={scene}
            scene={scene}
            first={index === 0}
            active={index === (mode === "light" ? activeScene : 0)}
          />
        ))}
        {live && (
          <SceneBoundary onError={() => setFailed(true)}>
            <Suspense fallback={null}>
              <PitchCanvas
                className={`pitch-backdrop__canvas${canvasReady ? " is-ready" : ""}`}
                progressRef={progressRef}
                sceneCount={SCENES.length}
                running={onScreen}
                onReady={() => setCanvasReady(true)}
                onContextLost={() => setFailed(true)}
              />
            </Suspense>
          </SceneBoundary>
        )}
        <div className="pitch-backdrop__scrim" />
      </div>
    </div>
  );
}
