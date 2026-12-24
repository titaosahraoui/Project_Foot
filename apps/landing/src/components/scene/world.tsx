import { useFrame } from "@react-three/fiber";
import {
  createContext,
  useContext,
  type ReactNode,
  type RefObject,
} from "react";
import {
  createMatch,
  stepMatch,
  type Journey,
  type Match,
} from "@/lib/match/match";

/** What every part of the scene reads each frame: the match, and how far the visitor has scrolled. */
export type World = {
  match: Match;
  journey: Journey;
  /** The camera's place along the shots, which trails the scroll. */
  track: RefObject<number>;
};

const WorldContext = createContext<World | null>(null);

export function useWorld(): World {
  const world = useContext(WorldContext);
  if (!world) throw new Error("The scene is outside its WorldProvider");
  return world;
}

export function createWorld(journey: Journey): World {
  return {
    match: createMatch(),
    journey,
    track: { current: journey.position },
  };
}

/** A frame after a pause reports the whole pause as its delta; never play more than this at once. */
export const MAX_FRAME_SECONDS = 0.05;

/** Plays the match. It is mounted first, so everything drawn in a frame shows the same moment. */
function Referee({ world }: { world: World }) {
  useFrame((_, delta) =>
    stepMatch(world.match, Math.min(delta, MAX_FRAME_SECONDS), world.journey),
  );
  return null;
}

export function WorldProvider({
  world,
  children,
}: {
  world: World;
  children: ReactNode;
}) {
  return (
    <WorldContext.Provider value={world}>
      <Referee world={world} />
      {children}
    </WorldContext.Provider>
  );
}
