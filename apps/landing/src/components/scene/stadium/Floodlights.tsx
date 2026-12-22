import { marketing } from "@footconnect/ui";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  ConeGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  Points,
  PointsMaterial,
  Quaternion,
  ShaderMaterial,
  Vector3,
  type DirectionalLight,
  type Texture,
} from "three";
import { PEOPLE } from "@/lib/match/people";
import { ringLength, ringPoint } from "@/lib/stadiumRing";
import { useWorld } from "../world";
import { ROOF } from "./Stands";

const { light } = marketing.scene;

/** Metres between two banks of lamps along the roof's edge. */
const BANK_GAP = 7;

function banks(): Vector3[] {
  const count = Math.round(ringLength(ROOF.inner) / BANK_GAP);
  return Array.from({ length: count }, (_, index) => {
    const { x, z } = ringPoint((index + 0.5) / count, ROOF.inner - 0.4);
    return new Vector3(x, ROOF.edgeHeight - 0.3, z);
  });
}

/** The lamps: a bright bar per bank, leaning in, and a glow around each. */
function lamps(glow: Texture): {
  bars: InstancedMesh;
  halos: Points;
  dispose: () => void;
} {
  const places = banks();
  const material = new MeshBasicMaterial({
    color: light.flood,
    toneMapped: false,
  });
  const bars = new InstancedMesh(
    new BoxGeometry(3.4, 0.7, 0.3),
    material,
    places.length,
  );
  const aim = new Object3D();
  places.forEach((place, index) => {
    aim.position.copy(place);
    aim.lookAt(place.x * 0.35, 0, place.z * 0.35);
    aim.updateMatrix();
    bars.setMatrixAt(index, aim.matrix);
  });

  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new Float32BufferAttribute(
      places.flatMap((place) => place.toArray()),
      3,
    ),
  );
  const halo = new PointsMaterial({
    map: glow,
    color: light.flood,
    size: 24,
    opacity: 0.62,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const halos = new Points(geometry, halo);
  const dispose = () => {
    bars.geometry.dispose();
    bars.dispose();
    for (const resource of [material, geometry, halo]) resource.dispose();
  };
  return { bars, halos, dispose };
}

/** Shafts of light in the night haze, from the roof towards the Pitch. */
function shafts(): { mesh: InstancedMesh; dispose: () => void } {
  const length = 46;
  const geometry = new ConeGeometry(9, length, 20, 1, true);
  geometry.translate(0, -length / 2, 0);
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      varying float vDown;
      varying float vRim;
      void main() {
        vDown = uv.y;
        vec4 seen = modelViewMatrix * instanceMatrix * vec4( position, 1.0 );
        vec3 out_ = normalize( mat3( modelViewMatrix ) * mat3( instanceMatrix ) * normal );
        vRim = abs( dot( out_, normalize( seen.xyz ) ) );
        gl_Position = projectionMatrix * seen;
      }`,
    fragmentShader: /* glsl */ `
      varying float vDown;
      varying float vRim;
      void main() {
        float strength = pow( vDown, 2.2 ) * pow( vRim, 2.4 ) * 0.16;
        gl_FragColor = vec4( vec3( 0.86, 0.93, 1.0 ) * strength, 1.0 );
      }`,
  });
  const places = banks().filter((_, index) => index % 4 === 1);
  const mesh = new InstancedMesh(geometry, material, places.length);
  const down = new Vector3(0, -1, 0);
  const matrix = new Matrix4();
  places.forEach((place, index) => {
    const towards = new Vector3(place.x * 0.35, 0, place.z * 0.2)
      .sub(place)
      .normalize();
    matrix.compose(
      place,
      new Quaternion().setFromUnitVectors(down, towards),
      new Vector3(1, 1, 1),
    );
    mesh.setMatrixAt(index, matrix);
  });
  mesh.frustumCulled = false;
  const dispose = () => {
    geometry.dispose();
    material.dispose();
    mesh.dispose();
  };
  return { mesh, dispose };
}

/** Directions the other floodlights throw shadows in, as angles on the ground. */
const FAINT_SHADOWS = [0.62, 2.45, 3.85] as const;

/**
 * Under floodlights everyone has a star of shadows. The strongest is a real one; these are the
 * others, painted as soft streaks from each person's feet.
 */
function FaintShadows() {
  const { match } = useWorld();
  const built = useMemo(() => {
    const geometry = new PlaneGeometry(0.62, 1, 1, 1);
    geometry.rotateX(-Math.PI / 2);
    geometry.translate(0, 0, 0.5);
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      vertexShader: /* glsl */ `
        varying vec2 vPlace;
        void main() {
          vPlace = vec2( position.x / 0.31, position.z );
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4( position, 1.0 );
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vPlace;
        void main() {
          float side = 1.0 - smoothstep( 0.15, 1.0, abs( vPlace.x ) );
          float reach = ( 1.0 - vPlace.y ) * smoothstep( 0.0, 0.06, vPlace.y );
          gl_FragColor = vec4( 0.0, 0.015, 0.0, side * reach * 0.42 );
        }`,
    });
    const mesh = new InstancedMesh(
      geometry,
      material,
      PEOPLE.length * FAINT_SHADOWS.length,
    );
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
    return { mesh, geometry, material };
  }, []);
  useEffect(
    () => () => {
      built.geometry.dispose();
      built.material.dispose();
      built.mesh.dispose();
    },
    [built],
  );

  const place = useMemo(() => new Object3D(), []);
  useFrame(() => {
    match.people.forEach((mover, person) => {
      FAINT_SHADOWS.forEach((angle, index) => {
        place.position.set(mover.x, 0.015, mover.z);
        place.rotation.set(0, angle, 0);
        place.scale.set(1, 1, 2.3);
        place.updateMatrix();
        built.mesh.setMatrixAt(
          person * FAINT_SHADOWS.length + index,
          place.matrix,
        );
      });
    });
    built.mesh.instanceMatrix.needsUpdate = true;
  });

  return <primitive object={built.mesh} />;
}

/** Side of the square the real shadows cover, in metres. It travels with the play. */
const SHADOW_REACH = 34;
const SUN = new Vector3(-26, 38, 24);

/** The floodlights: what lights the Pitch, and the lamps you can see doing it. */
export function Floodlights({
  glow,
  shadowMap,
}: {
  glow: Texture;
  shadowMap: number;
}) {
  const { match } = useWorld();
  const key = useRef<DirectionalLight>(null);
  const built = useMemo(
    () => ({ lamps: lamps(glow), shafts: shafts() }),
    [glow],
  );
  useEffect(
    () => () => {
      built.lamps.dispose();
      built.shafts.dispose();
    },
    [built],
  );

  useFrame(() => {
    if (!key.current) return;
    // Whole metres only: a shadow map that slides by fractions of a texel shimmers.
    const x = Math.round(match.focus.x);
    const z = Math.round(match.focus.z * 0.6);
    key.current.position.set(x + SUN.x, SUN.y, z + SUN.z);
    key.current.target.position.set(x, 0, z);
    key.current.target.updateMatrixWorld();
  });

  return (
    <>
      <hemisphereLight args={[light.sky, light.ground, 0.85]} />
      <directionalLight
        ref={key}
        color={light.flood}
        intensity={2.5}
        castShadow
        shadow-mapSize={[shadowMap, shadowMap]}
        shadow-camera-left={-SHADOW_REACH}
        shadow-camera-right={SHADOW_REACH}
        shadow-camera-top={SHADOW_REACH}
        shadow-camera-bottom={-SHADOW_REACH}
        shadow-camera-near={5}
        shadow-camera-far={110}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
      {/* The other three corners, without shadows of their own. */}
      <directionalLight
        position={[40, 34, 30]}
        color={light.flood}
        intensity={0.8}
      />
      <directionalLight
        position={[36, 32, -40]}
        color={light.flood}
        intensity={1.15}
      />
      <directionalLight
        position={[-40, 32, -34]}
        color={light.flood}
        intensity={0.9}
      />
      <primitive object={built.lamps.bars} />
      <primitive object={built.lamps.halos} />
      <primitive object={built.shafts.mesh} />
      <FaintShadows />
    </>
  );
}
