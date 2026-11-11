import { colors, marketing } from "@footconnect/ui";
import { Canvas, useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type ReactNode, type RefObject } from "react";
import { MathUtils } from "three";
import { cameraTrack, poseAt, pullBack } from "@/lib/sceneCamera";
import { PitchWorld } from "./PitchWorld";
import { CAMERA_POSES } from "./sceneLayout";
import { SceneLayers } from "./SceneLayers";
import { TrackContext } from "./sceneTrack";
import { glowTexture } from "./textures";

const { fov, cameraTravelShare, cameraDamping, designAspect, maxPullBack, maxPixelRatio } =
  marketing.scene;

/** A frame after a pause reports the whole pause as its delta; never ease across more than this. */
const MAX_FRAME_SECONDS = 0.1;

type RigProps = {
  progressRef: RefObject<number>;
  sceneCount: number;
  onFirstFrame: () => void;
  children: ReactNode;
};

/** Moves the camera through the scenes as the scroll progresses, and tells the props where it is. */
function CameraRig({ progressRef, sceneCount, onFirstFrame, children }: RigProps) {
  const track = useRef(cameraTrack(progressRef.current, sceneCount, cameraTravelShare));
  const started = useRef(false);

  useFrame(({ camera, size, clock }, delta) => {
    const target = cameraTrack(progressRef.current, sceneCount, cameraTravelShare);
    const step = Math.min(delta, MAX_FRAME_SECONDS);
    track.current = MathUtils.damp(track.current, target, cameraDamping, step);

    const distance = pullBack(size.width / size.height, { designAspect, max: maxPullBack });
    const pose = poseAt(track.current, CAMERA_POSES, distance);
    // A slow drift, so a scene the visitor rests on is never a still frame.
    const drift = Math.sin(clock.elapsedTime * 0.25) * 0.012;
    camera.position.set(
      pose.position[0] * (1 + drift),
      pose.position[1],
      pose.position[2] * (1 - drift),
    );
    camera.lookAt(...pose.target);

    if (!started.current) {
      started.current = true;
      // This runs before the frame is drawn: report it on the next one, when there are pixels.
      requestAnimationFrame(onFirstFrame);
    }
  });

  return <TrackContext.Provider value={track}>{children}</TrackContext.Provider>;
}

type Props = {
  className: string;
  /** Scroll progress through the scenes, 0 to 1, written by the page on every scroll frame. */
  progressRef: RefObject<number>;
  sceneCount: number;
  /** False while the scene is off-screen or the tab is hidden: rendering stops completely. */
  running: boolean;
  /** The first frame has been drawn. */
  onReady: () => void;
  /** The browser took the WebGL context away, so the scene can no longer draw. */
  onContextLost: () => void;
};

/**
 * The live 3D Pitch: one canvas, a code-built floodlit Pitch at night, and a camera that the scroll
 * moves through five scenes. Default export so the page can load three.js as its own chunk.
 */
export default function PitchCanvas(props: Props) {
  const { className, progressRef, sceneCount, running, onReady, onContextLost } = props;
  const glow = useMemo(glowTexture, []);
  useEffect(() => () => glow.dispose(), [glow]);

  return (
    <div className={className}>
      <Canvas
        // The backdrop is decorative: it never takes pointer input from the page above it.
        style={{ pointerEvents: "none" }}
        // Unlit, untoned colours: what the scene shows is exactly the design tokens.
        flat
        frameloop={running ? "always" : "never"}
        dpr={[1, maxPixelRatio]}
        camera={{ fov, near: 0.5, far: 1200, position: [...(CAMERA_POSES[0]?.position ?? [0, 10, 36])] }}
        gl={{ antialias: true, powerPreference: "high-performance" }}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener("webglcontextlost", onContextLost, { once: true });
        }}
      >
        <color attach="background" args={[colors.bgBase]} />
        {/* Far enough out that the map scene, seen from high above, stays clear on a phone. */}
        <fog attach="fog" args={[colors.bgBase, 220, 950]} />
        <CameraRig progressRef={progressRef} sceneCount={sceneCount} onFirstFrame={onReady}>
          <PitchWorld glow={glow} />
          <SceneLayers glow={glow} />
        </CameraRig>
      </Canvas>
    </div>
  );
}
