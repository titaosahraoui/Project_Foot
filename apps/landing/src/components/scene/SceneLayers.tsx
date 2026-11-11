import { colors } from "@footconnect/ui";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  BufferGeometry,
  Float32BufferAttribute,
  Line,
  LineBasicMaterial,
  LineSegments,
  MathUtils,
  PlaneGeometry,
  type Group,
  type Mesh,
  type MeshBasicMaterial,
  type Object3D,
  type Texture,
} from "three";
import { BOARD, FLAT, MAP_PINS, PITCH, TIMELINE } from "./sceneLayout";
import { SceneLayer, useLayerWeight } from "./sceneTrack";

/** Frees the GPU buffers of objects built by hand for one mount of the scene. */
function useDisposeOnUnmount(objects: readonly (Line | LineSegments)[]): void {
  useEffect(
    () => () => {
      for (const object of objects) {
        object.geometry.dispose();
        (object.material as LineBasicMaterial).dispose();
      }
    },
    [objects],
  );
}

function lineGeometry(points: number[]): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(points, 3));
  return geometry;
}

/* ---- 1. Kickoff: availability goes out from the centre spot ---- */

function Pulses() {
  const weight = useLayerWeight();
  const rings = useRef<Group>(null);
  const count = 3;
  const period = 4.2;

  useFrame(({ clock }) => {
    rings.current?.children.forEach((ring, index) => {
      const age = (clock.elapsedTime / period + index / count) % 1;
      ring.scale.setScalar(MathUtils.lerp(3, 19, age));
      ((ring as Mesh).material as MeshBasicMaterial).opacity = (1 - age) * 0.7 * weight.current;
    });
  });

  return (
    <group ref={rings} position={[0, 0.04, 0]}>
      {Array.from({ length: count }, (_, index) => (
        <mesh key={index} rotation={FLAT} userData={{ fadesItself: true }}>
          <ringGeometry args={[0.975, 1, 96]} />
          <meshBasicMaterial color={colors.brand} transparent depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

/* ---- 2. Find opponents: other Teams on an abstract map of the district ---- */

/** Streets as an uneven grid, turned a few degrees so it reads as a city and not as graph paper. */
function streets(): LineSegments {
  const reach = 420;
  const blocks = [26, 38, 22, 44, 30];
  const points: number[] = [];
  let offset = -reach;
  for (let index = 0; offset <= reach; index += 1) {
    points.push(offset, 0, -reach, offset, 0, reach, -reach, 0, offset, reach, 0, offset);
    offset += blocks[index % blocks.length] ?? reach;
  }
  const lines = new LineSegments(
    lineGeometry(points),
    new LineBasicMaterial({ color: colors.textMuted, opacity: 0.2 }),
  );
  lines.rotation.y = 0.21;
  lines.position.y = -0.05;
  return lines;
}

/** The bay, north of the district: one long curve of coast. */
function coast(): Line {
  const points: number[] = [];
  for (let x = -460; x <= 460; x += 10) {
    points.push(x, 0, -40 - 34 * Math.cos(x / 120) + 5 * Math.sin(x / 23));
  }
  return new Line(lineGeometry(points), new LineBasicMaterial({ color: colors.info, opacity: 0.7 }));
}

/** Straight lines from the Pitch to every other Team; the first is the recommended opponent. */
function links(): { recommended: Line; others: LineSegments } {
  const [first, ...rest] = MAP_PINS;
  const height = 0.3;
  return {
    recommended: new Line(
      lineGeometry(first ? [0, height, 0, first[0], height, first[1]] : []),
      new LineBasicMaterial({ color: colors.brand, opacity: 0.95 }),
    ),
    others: new LineSegments(
      lineGeometry(rest.flatMap(([x, z]) => [0, height, 0, x, height, z])),
      new LineBasicMaterial({ color: colors.paper, opacity: 0.16 }),
    ),
  };
}

function OpponentMap({ glow }: { glow: Texture }) {
  const built = useMemo(() => ({ streets: streets(), coast: coast(), ...links() }), []);
  useDisposeOnUnmount(useMemo(() => Object.values(built), [built]));
  const halo = useRef<Mesh>(null);

  useFrame(({ clock }) => {
    halo.current?.scale.setScalar(1 + (Math.sin(clock.elapsedTime * 2.4) + 1) * 0.35);
  });

  return (
    <>
      <primitive object={built.streets} />
      <primitive object={built.coast} />
      <primitive object={built.others} />
      <primitive object={built.recommended} />
      {/* The Pitch itself, lit up among the dark blocks. */}
      <sprite position={[0, 2, 0]} scale={[PITCH.length * 2.6, PITCH.length * 2.6, 1]}>
        <spriteMaterial map={glow} color={colors.brand} blending={AdditiveBlending} depthTest={false} opacity={0.5} />
      </sprite>
      {MAP_PINS.map(([x, z], index) => {
        const recommended = index === 0;
        const color = recommended ? colors.brand : colors.paper;
        return (
          <group key={`${x}:${z}`} position={[x, 0.2, z]}>
            <mesh rotation={FLAT}>
              <circleGeometry args={[recommended ? 3.4 : 2.6, 32]} />
              <meshBasicMaterial color={color} opacity={recommended ? 1 : 0.7} />
            </mesh>
            <mesh rotation={FLAT} ref={recommended ? halo : undefined}>
              <ringGeometry args={[5.2, 5.7, 48]} />
              <meshBasicMaterial color={color} opacity={recommended ? 0.9 : 0.3} />
            </mesh>
          </group>
        );
      })}
    </>
  );
}

/* ---- 3. Book a Pitch: Slots on a timeline, one of them picked ---- */

/** Slots someone else already holds. */
const TAKEN_SLOTS = new Set([0, 1, 4]);

function SlotTimeline({ glow }: { glow: Texture }) {
  const { slots, slotWidth, slotHeight, gap, selected, y, z } = TIMELINE;
  const span = slots * slotWidth + (slots - 1) * gap;
  const outline = useMemo(() => new PlaneGeometry(slotWidth, slotHeight), [slotWidth, slotHeight]);
  useEffect(() => () => outline.dispose(), [outline]);
  const picked = useRef<Group>(null);

  useFrame(({ clock }) => {
    if (picked.current) picked.current.position.y = Math.sin(clock.elapsedTime * 1.8) * 0.12;
  });

  return (
    <group position={[-span / 2 + slotWidth / 2, y, z]}>
      {Array.from({ length: slots }, (_, index) => {
        const isPicked = index === selected;
        const taken = TAKEN_SLOTS.has(index);
        return (
          <group key={index} position={[index * (slotWidth + gap), 0, 0]} ref={isPicked ? picked : undefined}>
            <mesh>
              <planeGeometry args={[slotWidth, slotHeight]} />
              <meshBasicMaterial
                color={isPicked ? colors.brand : taken ? colors.surfaceContainerHighest : colors.paper}
                opacity={isPicked ? 0.95 : taken ? 0.75 : 0.07}
              />
            </mesh>
            {!taken && (
              <lineSegments>
                <edgesGeometry args={[outline]} />
                <lineBasicMaterial color={isPicked ? colors.brand : colors.paper} opacity={isPicked ? 1 : 0.6} />
              </lineSegments>
            )}
            {isPicked && (
              <sprite scale={[slotWidth * 3.2, slotHeight * 4.2, 1]}>
                <spriteMaterial map={glow} color={colors.brand} blending={AdditiveBlending} depthTest={false} opacity={0.5} />
              </sprite>
            )}
            {/* The hour mark under each Slot. */}
            <mesh position={[-slotWidth / 2, -slotHeight / 2 - 0.75, 0]}>
              <planeGeometry args={[0.07, 0.6]} />
              <meshBasicMaterial color={colors.paper} opacity={0.6} />
            </mesh>
          </group>
        );
      })}
      <mesh position={[span / 2 - slotWidth / 2, -slotHeight / 2 - 0.75, 0]}>
        <planeGeometry args={[span + 2, 0.05]} />
        <meshBasicMaterial color={colors.paper} opacity={0.45} />
      </mesh>
    </group>
  );
}

/* ---- 4. Play and verify: both Captains and the Pitch Owner confirm the score ---- */

function Confirmations() {
  const weight = useLayerWeight();
  const group = useRef<Group>(null);
  const confirmed = useRef([0, 0, 0]);
  const spacing = 2.5;

  useFrame(({ camera }, delta) => {
    const row = group.current;
    if (!row) return;
    row.quaternion.copy(camera.quaternion);
    row.children.forEach((badge, index) => {
      // The three confirmations arrive one after the other as the camera settles on the scene.
      const due = weight.current > 0.45 + index * 0.22 ? 1 : 0;
      const value = MathUtils.damp(confirmed.current[index] ?? 0, due, 6, delta);
      confirmed.current[index] = value;
      badge.scale.setScalar(0.85 + value * 0.15);
      badge.traverse((part: Object3D) => {
        const material = (part as Mesh).material as MeshBasicMaterial | undefined;
        if (!material) return;
        const pending = part.userData.pending === true;
        material.opacity = weight.current * (pending ? 0.45 * (1 - value) : value);
      });
    });
  });

  return (
    <group ref={group} position={[0, 3.3, 0]}>
      {[-1, 0, 1].map((slot) => (
        <group key={slot} position={[slot * spacing, 0, 0]}>
          <mesh userData={{ fadesItself: true, pending: true }}>
            <ringGeometry args={[0.86, 0.94, 48]} />
            <meshBasicMaterial color={colors.paper} transparent depthWrite={false} />
          </mesh>
          <mesh userData={{ fadesItself: true }}>
            <circleGeometry args={[0.94, 48]} />
            <meshBasicMaterial color={colors.accent} transparent depthWrite={false} />
          </mesh>
          {/* The tick: a short stroke and a long one. */}
          <mesh position={[-0.3, -0.12, 0.01]} rotation={[0, 0, Math.PI / 4]} userData={{ fadesItself: true }}>
            <planeGeometry args={[0.16, 0.5]} />
            <meshBasicMaterial color={colors.textOnGreen} transparent depthWrite={false} />
          </mesh>
          <mesh position={[0.2, 0.04, 0.01]} rotation={[0, 0, -Math.PI / 4]} userData={{ fadesItself: true }}>
            <planeGeometry args={[0.16, 0.95]} />
            <meshBasicMaterial color={colors.textOnGreen} transparent depthWrite={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/* ---- 5. Elo updates: the Team climbs the standings ---- */

function Standings({ glow }: { glow: Texture }) {
  const weight = useLayerWeight();
  const { x, rows, rowWidth, rowHeight, gap, base } = BOARD;
  const team = useRef<Group>(null);
  const others = useRef<Group>(null);
  /** The Team starts fourth and finishes second. Places count from 0 at the top. */
  const from = 3;
  const to = 1;
  const heightOf = (place: number) => base + (rows - 1 - place) * (rowHeight + gap);

  useFrame(() => {
    const climbed = MathUtils.smoothstep(weight.current, 0.35, 1);
    const place = MathUtils.lerp(from, to, climbed);
    if (team.current) team.current.position.y = heightOf(place);
    // Each Team it passes drops one place.
    others.current?.children.forEach((row) => {
      const start = row.userData.place as number;
      const dropped = start >= to && start < from ? MathUtils.clamp(start + 1 - place, 0, 1) : 0;
      row.position.y = heightOf(start + dropped);
    });
  });

  return (
    <group position={[x, 0, 0]} rotation={[0, -Math.PI / 2, 0]}>
      <group ref={others}>
        {Array.from({ length: rows }, (_, place) => place)
          .filter((place) => place !== from)
          .map((place) => (
            <mesh key={place} userData={{ place }}>
              <planeGeometry args={[rowWidth, rowHeight]} />
              <meshBasicMaterial color={colors.surfaceContainerHighest} opacity={0.9} />
            </mesh>
          ))}
      </group>
      <group ref={team} position={[0, 0, 0.25]}>
        <sprite scale={[rowWidth * 1.9, rowHeight * 7, 1]}>
          <spriteMaterial map={glow} color={colors.brand} blending={AdditiveBlending} depthTest={false} opacity={0.28} />
        </sprite>
        <mesh>
          <planeGeometry args={[rowWidth + 0.8, rowHeight]} />
          <meshBasicMaterial color={colors.brand} />
        </mesh>
      </group>
    </group>
  );
}

/** The props of the five scenes. Each set shows only while the camera is on or near its scene. */
export function SceneLayers({ glow }: { glow: Texture }) {
  return (
    <>
      <SceneLayer index={0}>
        <Pulses />
      </SceneLayer>
      <SceneLayer index={1}>
        <OpponentMap glow={glow} />
      </SceneLayer>
      <SceneLayer index={2}>
        <SlotTimeline glow={glow} />
      </SceneLayer>
      <SceneLayer index={3}>
        <Confirmations />
      </SceneLayer>
      <SceneLayer index={4}>
        <Standings glow={glow} />
      </SceneLayer>
    </>
  );
}
