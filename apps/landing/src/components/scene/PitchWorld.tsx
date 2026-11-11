import { colors } from "@footconnect/ui";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { AdditiveBlending, DoubleSide, type Group, type Texture } from "three";
import { FLAT, GOAL, HOME_SPOTS, MAST, PITCH } from "./sceneLayout";
import { pitchTexture } from "./textures";

/** Disposes a texture built for one mount of the scene. */
function useDisposable<T extends Texture>(build: () => T): T {
  const texture = useMemo(build, [build]);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

function Ground() {
  const turf = useDisposable(pitchTexture);
  const { length, width, apron } = PITCH;

  return (
    <>
      <mesh rotation={FLAT} position={[0, -0.06, 0]}>
        <planeGeometry args={[900, 900]} />
        <meshBasicMaterial color={colors.bgBase} />
      </mesh>
      {/* The run-off around the Pitch, inside the fence. */}
      <mesh rotation={FLAT} position={[0, -0.03, 0]}>
        <planeGeometry args={[length + apron * 2, width + apron * 2]} />
        <meshBasicMaterial color={colors.surfaceContainerLow} />
      </mesh>
      <mesh rotation={FLAT}>
        <planeGeometry args={[length, width]} />
        <meshBasicMaterial map={turf} />
      </mesh>
    </>
  );
}

function Floodlight({ x, z, glow }: { x: number; z: number; glow: Texture }) {
  // Each lamp head leans in towards the centre spot.
  const facing = Math.atan2(-x, -z);

  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, MAST.height / 2, 0]}>
        <cylinderGeometry args={[0.12, 0.2, MAST.height, 8]} />
        <meshBasicMaterial color={colors.surfaceBright} />
      </mesh>
      <group position={[0, MAST.height, 0]} rotation={[0, facing, 0]}>
        <mesh rotation={[0.5, 0, 0]}>
          <boxGeometry args={[2.6, 1.1, 0.25]} />
          <meshBasicMaterial color={colors.primary} />
        </mesh>
      </group>
      <sprite position={[0, MAST.height, 0]} scale={[13, 13, 1]}>
        <spriteMaterial
          map={glow}
          color={colors.brandHover}
          blending={AdditiveBlending}
          depthWrite={false}
          depthTest={false}
          opacity={0.55}
        />
      </sprite>
    </group>
  );
}

function Goal({ side }: { side: -1 | 1 }) {
  const { width, height, depth } = GOAL;
  const bar = 0.1;

  return (
    <group position={[(side * PITCH.length) / 2, 0, 0]}>
      {[-1, 1].map((post) => (
        <mesh key={post} position={[0, height / 2, (post * width) / 2]}>
          <boxGeometry args={[bar, height, bar]} />
          <meshBasicMaterial color={colors.paper} />
        </mesh>
      ))}
      <mesh position={[0, height, 0]}>
        <boxGeometry args={[bar, bar, width + bar]} />
        <meshBasicMaterial color={colors.paper} />
      </mesh>
      {/* The net, as a faint sheet behind the line. */}
      <mesh position={[(side * depth) / 2, height / 2, 0]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial color={colors.paper} transparent opacity={0.08} side={DoubleSide} depthWrite={false} />
      </mesh>
    </group>
  );
}

/** One Team: five stylised players that sway on the spot, as if waiting for the whistle. */
function Team({ side, color }: { side: -1 | 1; color: string }) {
  const group = useRef<Group>(null);

  useFrame(({ clock }) => {
    group.current?.children.forEach((player, index) => {
      player.position.y = Math.abs(Math.sin(clock.elapsedTime * 1.6 + index * 1.7 + side)) * 0.12;
    });
  });

  return (
    <group ref={group}>
      {HOME_SPOTS.map(([x, z]) => (
        <group key={`${x}:${z}`} position={[-side * x, 0, -side * z]}>
          <mesh position={[0, 0.75, 0]}>
            <capsuleGeometry args={[0.32, 0.8, 4, 12]} />
            <meshBasicMaterial color={color} />
          </mesh>
          <mesh position={[0, 1.72, 0]}>
            <sphereGeometry args={[0.24, 16, 12]} />
            <meshBasicMaterial color={color} />
          </mesh>
          {/* A contact shadow keeps the player on the turf. */}
          <mesh rotation={FLAT} position={[0, 0.02, 0]}>
            <circleGeometry args={[0.55, 20]} />
            <meshBasicMaterial color={colors.bgSunken} transparent opacity={0.55} depthWrite={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Everything that is always there: the ground, the Pitch, floodlights, goals, both Teams and the ball. */
export function PitchWorld({ glow }: { glow: Texture }) {
  return (
    <>
      <Ground />
      {[-1, 1].flatMap((x) =>
        [-1, 1].map((z) => <Floodlight key={`${x}:${z}`} x={x * MAST.x} z={z * MAST.z} glow={glow} />),
      )}
      <Goal side={-1} />
      <Goal side={1} />
      <Team side={-1} color={colors.brand} />
      <Team side={1} color={colors.paper} />
      <mesh position={[0, 0.22, 0]}>
        <sphereGeometry args={[0.22, 20, 14]} />
        <meshBasicMaterial color={colors.primary} />
      </mesh>
    </>
  );
}
