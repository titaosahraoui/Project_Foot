import { marketing } from "@footconnect/ui";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  PlaneGeometry,
  Points,
  Quaternion,
  ShaderMaterial,
  Vector3,
} from "three";
import { random, seatsIn, TIERS } from "@/lib/stadiumRing";
import { sinceGoal } from "@/lib/match/match";
import { useWorld } from "../world";

const FLAGS = 84;
const FLASHES = 260;

/** Big flags on poles, waved over the heads of the lower tier. */
function flags(uniforms: { time: { value: number } }) {
  const next = random(27);
  const seats = seatsIn(TIERS[0]).filter(
    ({ depth }) => depth > 0.08 && depth < 0.8,
  );
  const cloth = new PlaneGeometry(2.3, 1.5, 12, 4);
  cloth.translate(1.15, 3.15, 0);
  const pole = new CylinderGeometry(0.025, 0.025, 3, 5);
  pole.translate(0, 2.4, 0);
  const swing = /* glsl */ `
    float swing = sin( time * ( 1.5 + phase ) + phase * 40.0 ) * 0.42;
    float reach = transformed.y - 0.9;
    transformed.x += sin( swing ) * reach;
    transformed.y -= ( 1.0 - cos( swing ) ) * reach;`;
  const material = (isCloth: boolean) => {
    const own = new MeshLambertMaterial({ side: DoubleSide });
    own.onBeforeCompile = (shader) => {
      shader.uniforms.time = uniforms.time;
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          "#include <common>\nattribute float phase;\nuniform float time;",
        )
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          ${isCloth ? "transformed.z += sin( position.x * 3.0 - time * 7.0 + phase * 30.0 ) * 0.16 * position.x;" : ""}
          ${swing}`,
        );
    };
    return own;
  };
  const matrix = new Matrix4();
  const up = new Vector3(0, 1, 0);
  const phases = new Float32Array(FLAGS).map(() => next());
  const places = Array.from(
    { length: FLAGS },
    () => seats[Math.floor(next() * seats.length)]!,
  );
  const { kits } = marketing.scene;
  const dyes = [
    kits.home.shirt,
    kits.home.shirt,
    kits.away.shirt,
    kits.away.trim,
  ].map((dye) => new Color(dye).multiplyScalar(0.62));

  const meshes = [cloth, pole].map((geometry, part) => {
    geometry.setAttribute("phase", new InstancedBufferAttribute(phases, 1));
    const mesh = new InstancedMesh(geometry, material(part === 0), FLAGS);
    places.forEach(({ x, y, z, nx, nz }, index) => {
      matrix.compose(
        new Vector3(x, y, z),
        new Quaternion().setFromAxisAngle(up, Math.atan2(-nx, -nz)),
        new Vector3(1, 1, 1),
      );
      mesh.setMatrixAt(index, matrix);
      mesh.setColorAt(
        index,
        part === 0 ? dyes[index % dyes.length]! : new Color("#6d746f"),
      );
    });
    mesh.frustumCulled = false;
    return mesh;
  });
  return meshes;
}

/** Camera flashes going off around the stands: a few in open play, a storm for the goal. */
function flashes(uniforms: {
  time: { value: number };
  storm: { value: number };
}): Points<BufferGeometry, ShaderMaterial> {
  const next = random(5);
  const seats = TIERS.flatMap(seatsIn);
  const places = Array.from(
    { length: FLASHES },
    () => seats[Math.floor(next() * seats.length)]!,
  );
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new Float32BufferAttribute(
      places.flatMap(({ x, y, z, nx, nz }) => [
        x - nx * 0.4,
        y + 1.35,
        z - nz * 0.4,
      ]),
      3,
    ),
  );
  geometry.setAttribute(
    "phase",
    new Float32BufferAttribute(
      places.map(() => next()),
      1,
    ),
  );
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms,
    vertexShader: /* glsl */ `
      attribute float phase;
      uniform float time;
      uniform float storm;
      varying float vLit;
      void main() {
        // Each phone fires at its own moment, once every few seconds, for a tenth of one.
        float beat = time * mix( 0.16, 0.7, storm ) + phase * 17.0;
        float chosen = step( fract( sin( floor( beat ) * 12.9898 + phase * 78.233 ) * 43758.5453 ), mix( 0.12, 0.75, storm ) );
        vLit = chosen * ( 1.0 - smoothstep( 0.0, mix( 0.022, 0.09, storm ), fract( beat ) ) );
        vec4 seen = modelViewMatrix * vec4( position, 1.0 );
        gl_Position = projectionMatrix * seen;
        gl_PointSize = vLit > 0.0 ? clamp( 900.0 / - seen.z, 5.0, 26.0 ) : 0.0;
      }`,
    fragmentShader: /* glsl */ `
      varying float vLit;
      void main() {
        float away = length( gl_PointCoord - 0.5 ) * 2.0;
        float glow = pow( max( 0.0, 1.0 - away ), 3.0 ) + smoothstep( 0.24, 0.1, away );
        gl_FragColor = vec4( vec3( 0.92, 0.96, 1.0 ) * glow * vLit, 1.0 );
      }`,
  });
  return new Points(geometry, material);
}

/** What makes the stands feel alive from across the Pitch: flags and camera flashes. */
export function CrowdDetails() {
  const { match } = useWorld();
  const built = useMemo(() => {
    const time = { value: 0 };
    const storm = { value: 0 };
    return {
      time,
      storm,
      flags: flags({ time }),
      flashes: flashes({ time, storm }),
    };
  }, []);
  useEffect(
    () => () => {
      for (const mesh of [...built.flags, built.flashes])
        mesh.geometry.dispose();
      for (const mesh of built.flags) {
        (mesh.material as MeshLambertMaterial).dispose();
        mesh.dispose();
      }
      built.flashes.material.dispose();
    },
    [built],
  );

  useFrame((_, delta) => {
    const target = sinceGoal(match) > 0 ? 1 : 0;
    built.storm.value +=
      (target - built.storm.value) * (1 - Math.exp(-3 * Math.min(delta, 0.05)));
    built.time.value = match.clock;
  });

  return (
    <>
      {built.flags.map((mesh) => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
      <primitive object={built.flashes} />
    </>
  );
}
