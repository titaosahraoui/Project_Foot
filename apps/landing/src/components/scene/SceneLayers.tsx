import { colors } from "@footconnect/ui";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  BufferGeometry,
  DynamicDrawUsage,
  Float32BufferAttribute,
  InstancedMesh,
  Line,
  LineBasicMaterial,
  MathUtils,
  MeshBasicMaterial,
  Object3D,
  RingGeometry,
  ShaderMaterial,
  Color,
  type Group,
  type Mesh,
  type Texture,
} from "three";
import { sinceGoal } from "@/lib/match/match";
import { away, HOME, PEOPLE } from "@/lib/match/people";
import { CONFIRMATIONS, FLAT, SCREEN, STEP, TIMELINE } from "./sceneLayout";
import { SceneLayer, useLayerWeight } from "./sceneTrack";
import { slotTexture } from "./textures";
import { useWorld } from "./world";

/* ---- 1. Publish availability: it goes out from the ball across the Pitch ---- */

/** Side of the square the waves travel over, in metres. */
const WAVE_REACH = 64;

function Pulses() {
  const weight = useLayerWeight();
  const { match } = useWorld();
  const mesh = useRef<Mesh>(null);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: { time: { value: 0 }, strength: { value: 0 }, ink: { value: new Color(colors.brand) } },
        vertexShader: /* glsl */ `
          varying vec2 vPlace;
          void main() {
            vPlace = position.xy;
            gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
          }`,
        fragmentShader: /* glsl */ `
          varying vec2 vPlace;
          uniform float time;
          uniform float strength;
          uniform vec3 ink;
          void main() {
            float away = length( vPlace );
            // One wave every ten metres: a thin bright front with a fading wake behind it.
            float wave = fract( away / 10.0 - time * 0.42 );
            float soft = fwidth( away / 10.0 );
            float across = abs( fract( wave + 0.5 ) - 0.5 );
            float front = 1.0 - smoothstep( 0.006, 0.006 + soft * 1.6, across );
            float wake = pow( wave, 9.0 ) * 0.3;
            float fade = smoothstep( 0.3, 1.2, away ) * pow( 1.0 - smoothstep( 0.0, ${(WAVE_REACH / 2).toFixed(1)}, away ), 1.4 );
            gl_FragColor = vec4( ink * ( front + wake ) * fade * strength, 1.0 );
            #include <colorspace_fragment>
          }`,
      }),
    [],
  );
  useEffect(() => () => material.dispose(), [material]);

  useFrame(({ clock }) => {
    mesh.current?.position.set(match.ball.x, 0.05, match.ball.z);
    material.uniforms.time!.value = clock.elapsedTime;
    material.uniforms.strength!.value = weight.current * 0.8;
  });

  return (
    <mesh ref={mesh} rotation={FLAT} material={material} userData={{ fadesItself: true }}>
      <planeGeometry args={[WAVE_REACH, WAVE_REACH]} />
    </mesh>
  );
}

/* ---- 2. Get opponents: both Teams marked out, and the two Captains linked ---- */

/** Points along the arc between the Captains. */
const ARC_POINTS = 40;
const CAPTAINS = [HOME.anchor, away(HOME.anchor)] as const;

function Opponents() {
  const { match } = useWorld();
  const weight = useLayerWeight();
  const built = useMemo(() => {
    const outfield = PEOPLE.map((person, index) => ({ person, index })).filter(({ person }) => person.side !== "referee");
    const ring = new RingGeometry(0.86, 1, 40);
    ring.rotateX(-Math.PI / 2);
    const material = new MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false });
    const rings = new InstancedMesh(ring, material, outfield.length);
    rings.instanceMatrix.setUsage(DynamicDrawUsage);
    rings.frustumCulled = false;
    outfield.forEach(({ person }, slot) => {
      rings.setColorAt(slot, new Color(person.side === "home" ? colors.brand : colors.paper));
    });

    const curve = new BufferGeometry();
    curve.setAttribute("position", new Float32BufferAttribute(new Float32Array(ARC_POINTS * 3), 3).setUsage(DynamicDrawUsage));
    const arc = new Line(curve, new LineBasicMaterial({ color: colors.brand, toneMapped: false }));
    arc.frustumCulled = false;
    const dispose = () => {
      ring.dispose();
      material.dispose();
      rings.dispose();
      curve.dispose();
      (arc.material as LineBasicMaterial).dispose();
    };
    return { outfield, rings, arc, dispose };
  }, []);
  useEffect(() => built.dispose, [built]);

  const place = useMemo(() => new Object3D(), []);
  const spark = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    if (weight.current <= 0) return;
    const pulse = 1 + Math.sin(clock.elapsedTime * 3) * 0.1;
    built.outfield.forEach(({ index }, slot) => {
      const { x, z } = match.people[index]!;
      const captain = index === CAPTAINS[0] || index === CAPTAINS[1];
      place.position.set(x, 0.06, z);
      place.scale.setScalar(captain ? 2 * pulse : 1.15);
      place.updateMatrix();
      built.rings.setMatrixAt(slot, place.matrix);
    });
    built.rings.instanceMatrix.needsUpdate = true;

    const from = match.people[CAPTAINS[0]]!;
    const to = match.people[CAPTAINS[1]]!;
    const along = (share: number): [number, number, number] => [
      MathUtils.lerp(from.x, to.x, share),
      0.2 + Math.sin(share * Math.PI) * 5,
      MathUtils.lerp(from.z, to.z, share),
    ];
    const points = built.arc.geometry.getAttribute("position");
    for (let point = 0; point < ARC_POINTS; point += 1) points.setXYZ(point, ...along(point / (ARC_POINTS - 1)));
    points.needsUpdate = true;
    // The challenge goes across, and the answer comes back.
    const trip = (clock.elapsedTime * 0.45) % 2;
    spark.current?.position.set(...along(trip < 1 ? trip : 2 - trip));
  });

  return (
    <>
      <primitive object={built.rings} />
      <primitive object={built.arc} />
      <mesh ref={spark}>
        <sphereGeometry args={[0.36, 16, 12]} />
        <meshBasicMaterial color={colors.brand} toneMapped={false} />
      </mesh>
    </>
  );
}

/* ---- 3. Book a Pitch: an evening's Slots, one of them picked ---- */

const SLOTS = [
  { hour: "17:00", state: "taken" },
  { hour: "18:30", state: "free" },
  { hour: "20:00", state: "picked" },
  { hour: "21:30", state: "free" },
  { hour: "23:00", state: "taken" },
] as const;

function SlotTimeline({ glow }: { glow: Texture }) {
  const { match } = useWorld();
  const aspect = useThree(({ size }) => size.width / Math.max(1, size.height));
  // One row on a wide screen. A phone sees the three in the middle.
  const shown = aspect > 1 ? SLOTS : SLOTS.slice(1, 4);
  const textures = useMemo(() => shown.map(({ hour, state }) => slotTexture(hour, state)), [shown]);
  useEffect(() => () => textures.forEach((texture) => texture.dispose()), [textures]);
  const row = useRef<Group>(null);
  const { width, height, gap, y, z } = TIMELINE;

  useFrame(({ clock }) => {
    if (!row.current) return;
    row.current.position.x = match.focus.x * 0.6;
    row.current.children.forEach((slot, index) => {
      const picked = shown[index]?.state === "picked";
      slot.position.y = Math.sin(clock.elapsedTime * 1.1 + index * 0.9) * 0.12 + (picked ? 0.45 : 0);
    });
  });

  return (
    <group ref={row} position={[0, y, z]}>
      {shown.map(({ hour, state }, index) => (
        <group key={hour} position={[(index - (shown.length - 1) / 2) * (width + gap), 0, 0]}>
          {state === "picked" && (
            <sprite scale={[width * 2.4, height * 3.4, 1]} position={[0, 0, -0.2]}>
              <spriteMaterial map={glow} color={colors.brand} blending={AdditiveBlending} depthWrite={false} opacity={0.4} toneMapped={false} />
            </sprite>
          )}
          <mesh scale={state === "picked" ? 1.18 : 1}>
            <planeGeometry args={[width, height]} />
            <meshBasicMaterial map={textures[index]} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/* ---- 4. Verify the result: both Captains and the Pitch Owner confirm the score ---- */

/** Seconds after the goal the first confirmation lands, and between one and the next. */
const FIRST_CONFIRMATION = 1.1;
const NEXT_CONFIRMATION = 0.55;

function Confirmations() {
  const weight = useLayerWeight();
  const { match } = useWorld();
  const group = useRef<Group>(null);
  const confirmed = useRef([0, 0, 0]);
  const { x, y, z, spacing } = CONFIRMATIONS;

  useFrame(({ camera }, delta) => {
    const row = group.current;
    if (!row) return;
    row.quaternion.copy(camera.quaternion);
    row.children.forEach((badge, index) => {
      const due = sinceGoal(match) > FIRST_CONFIRMATION + index * NEXT_CONFIRMATION ? 1 : 0;
      const value = MathUtils.damp(confirmed.current[index] ?? 0, due, 7, Math.min(delta, 0.05));
      confirmed.current[index] = value;
      badge.scale.setScalar(0.62 + Math.sin(value * Math.PI) * 0.16 + value * 0.06);
      badge.traverse((part: Object3D) => {
        const material = (part as Mesh).material as MeshBasicMaterial | undefined;
        if (!material) return;
        const pending = part.userData.pending === true;
        material.opacity = weight.current * (pending ? 0.75 * (1 - value) : value);
      });
    });
  });

  return (
    <group ref={group} position={[x, y, z]}>
      {[-1, 0, 1].map((slot) => (
        <group key={slot} position={[slot * spacing, 0, 0]}>
          <mesh userData={{ fadesItself: true, pending: true }}>
            <ringGeometry args={[0.84, 0.94, 48]} />
            <meshBasicMaterial color={colors.paper} transparent depthTest={false} depthWrite={false} toneMapped={false} />
          </mesh>
          <mesh userData={{ fadesItself: true }}>
            <circleGeometry args={[0.98, 48]} />
            <meshBasicMaterial color={colors.accent} transparent depthTest={false} depthWrite={false} toneMapped={false} />
          </mesh>
          {/* The tick: a short stroke and a long one. */}
          <mesh position={[-0.3, -0.12, 0.01]} rotation={[0, 0, Math.PI / 4]} renderOrder={1} userData={{ fadesItself: true }}>
            <planeGeometry args={[0.17, 0.52]} />
            <meshBasicMaterial color={colors.textOnGreen} transparent depthTest={false} depthWrite={false} toneMapped={false} />
          </mesh>
          <mesh position={[0.2, 0.04, 0.01]} rotation={[0, 0, -Math.PI / 4]} renderOrder={1} userData={{ fadesItself: true }}>
            <planeGeometry args={[0.17, 0.97]} />
            <meshBasicMaterial color={colors.textOnGreen} transparent depthTest={false} depthWrite={false} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/* ---- 5. Elo updates: the Team climbs the standings on the big screen ---- */

const ROWS = 5;
/** Places count from 0 at the top. The Team starts fourth and finishes second. */
const FROM = 3;
const TO = 1;

function Standings() {
  const weight = useLayerWeight();
  const team = useRef<Group>(null);
  const others = useRef<Group>(null);
  const { width, height } = SCREEN;
  const rowHeight = (height - 1.6) / ROWS;
  const heightOf = (place: number) => height / 2 - 0.8 - (place + 0.5) * rowHeight;

  useFrame(() => {
    const climbed = MathUtils.smoothstep(weight.current, 0.45, 1);
    const place = MathUtils.lerp(FROM, TO, climbed);
    if (team.current) team.current.position.y = heightOf(place);
    // Each Team it passes drops one place.
    others.current?.children.forEach((row) => {
      const start = row.userData.place as number;
      const dropped = start >= TO && start < FROM ? MathUtils.clamp(start + 1 - place, 0, 1) : 0;
      row.position.y = heightOf(start + dropped);
    });
  });

  /** A crest, a name as a bar, and an Elo as a shorter one: shapes only, no invented Teams. */
  const row = (nameWidth: number, ink: string, crest: string) => (
    <>
      <mesh position={[-width / 2 + 2, 0, 0.03]}>
        <circleGeometry args={[rowHeight * 0.3, 32]} />
        <meshBasicMaterial color={crest} toneMapped={false} />
      </mesh>
      <mesh position={[-width / 2 + 3.4 + nameWidth / 2, 0, 0.03]}>
        <planeGeometry args={[nameWidth, rowHeight * 0.24]} />
        <meshBasicMaterial color={ink} toneMapped={false} />
      </mesh>
      <mesh position={[width / 2 - 2.4, 0, 0.03]}>
        <planeGeometry args={[2, rowHeight * 0.24]} />
        <meshBasicMaterial color={ink} toneMapped={false} />
      </mesh>
    </>
  );

  return (
    <group position={[SCREEN.x - 0.1, SCREEN.y, 0]} rotation={[0, -Math.PI / 2, 0]}>
      <mesh>
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial color={colors.bgSunken} toneMapped={false} />
      </mesh>
      <group ref={others} position={[0, 0, 0.05]}>
        {Array.from({ length: ROWS }, (_, place) => place)
          .filter((place) => place !== FROM)
          .map((place) => (
            <group key={place} userData={{ place }}>
              <mesh>
                <planeGeometry args={[width - 1.6, rowHeight * 0.84]} />
                <meshBasicMaterial color={colors.surfaceContainerHigh} toneMapped={false} />
              </mesh>
              {row(6.4 + ((place * 5) % 4), colors.textMuted, colors.outline)}
            </group>
          ))}
      </group>
      <group ref={team} position={[0, 0, 0.15]}>
        <mesh>
          <planeGeometry args={[width - 0.7, rowHeight * 0.94]} />
          <meshBasicMaterial color={colors.brand} toneMapped={false} />
        </mesh>
        {row(8.2, colors.textOnLime, colors.textOnLime)}
      </group>
    </group>
  );
}

/** The props of the loop's five steps. Each set shows only while the camera is on or near its step. */
export function SceneLayers({ glow }: { glow: Texture }) {
  return (
    <>
      <SceneLayer index={STEP.publish}>
        <Pulses />
      </SceneLayer>
      <SceneLayer index={STEP.opponents}>
        <Opponents />
      </SceneLayer>
      <SceneLayer index={STEP.book}>
        <SlotTimeline glow={glow} />
      </SceneLayer>
      <SceneLayer index={STEP.verify}>
        <Confirmations />
      </SceneLayer>
      <SceneLayer index={STEP.elo}>
        <Standings />
      </SceneLayer>
    </>
  );
}
