import { marketing } from "@footconnect/ui";
import { Canvas } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useState } from "react";
import { NeutralToneMapping } from "three";
import type { SceneQuality } from "@/lib/deviceCapability";
import type { Journey } from "@/lib/match/match";
import { AdaptiveResolution, Director } from "./Director";
import { Ball } from "./players/Ball";
import { preloadPlayers } from "./players/playerAssets";
import { Players } from "./players/Players";
import { SceneLayers } from "./SceneLayers";
import { BigScreens, Boards, CornerFlags } from "./stadium/Boards";
import { Crowd, preloadCrowd } from "./stadium/Crowd";
import { CrowdDetails } from "./stadium/CrowdDetails";
import { Floodlights } from "./stadium/Floodlights";
import { Goals } from "./stadium/Goals";
import { Stands } from "./stadium/Stands";
import { Turf } from "./stadium/Turf";
import { glowTexture, loadSceneFonts } from "./textures";
import { createWorld, WorldProvider } from "./world";

preloadPlayers();
preloadCrowd();

const { haze } = marketing.scene.light;

type Props = {
  className: string;
  /** Where the visitor is along the page, written by the backdrop on every scroll frame. */
  journey: Journey;
  quality: SceneQuality;
  /** False while the scene is off-screen or the tab is hidden: rendering stops completely. */
  running: boolean;
  /** The first complete frame has been drawn. */
  onReady: () => void;
  /** The browser took the WebGL context away, so the scene can no longer draw. */
  onContextLost: () => void;
};

/**
 * The live match: a floodlit stadium at night, two Teams playing in it, and a camera that the scroll
 * moves from shot to shot. Default export so the page can load three.js as its own chunk.
 */
export default function PitchCanvas({ className, journey, quality, running, onReady, onContextLost }: Props) {
  const world = useMemo(() => createWorld(journey), [journey]);
  const glow = useMemo(glowTexture, []);
  useEffect(() => () => glow.dispose(), [glow]);

  // Shirt numbers and boards are drawn with the page's display face, so it has to be there first.
  const [lettered, setLettered] = useState(false);
  useEffect(() => {
    let current = true;
    const done = () => {
      if (current) setLettered(true);
    };
    loadSceneFonts().then(done, done);
    return () => {
      current = false;
    };
  }, []);

  // Never more pixels than the screen has.
  const maxRatio = Math.min(quality.pixelRatio, Math.max(1, window.devicePixelRatio));

  return (
    <div className={className}>
      <Canvas
        // The backdrop is decorative: it never takes pointer input from the page above it.
        style={{ pointerEvents: "none" }}
        shadows="percentage"
        frameloop={running ? "always" : "never"}
        dpr={[1, maxRatio]}
        camera={{ near: 0.3, far: 420 }}
        gl={{ antialias: true, powerPreference: "high-performance", toneMapping: NeutralToneMapping, toneMappingExposure: 1.05 }}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener("webglcontextlost", onContextLost, { once: true });
        }}
      >
        <color attach="background" args={[haze]} />
        <fog attach="fog" args={[haze, 70, 330]} />
        <WorldProvider world={world}>
          {/* All or nothing: the canvas shows once every part of the match has loaded. */}
          <Suspense fallback={null}>
            {lettered && (
              <>
                <Director onFirstFrame={onReady} />
                <AdaptiveResolution max={maxRatio} />
                <Floodlights glow={glow} shadowMap={quality.shadowMap} />
                <Turf />
                <Goals />
                <CornerFlags />
                <Stands />
                <Boards />
                <BigScreens />
                <Crowd size={quality.crowd} detailed={quality.detailedCrowd} />
                <CrowdDetails />
                <Players />
                <Ball />
                <SceneLayers glow={glow} />
              </>
            )}
          </Suspense>
        </WorldProvider>
      </Canvas>
    </div>
  );
}
