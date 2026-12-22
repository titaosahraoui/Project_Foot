import { colors } from "@footconnect/ui";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  MeshBasicMaterial,
} from "three";
import { PITCH, GOAL } from "@/lib/match/pitch";
import { sinceGoal } from "@/lib/match/match";
import { SHOT } from "@/lib/match/passage";
import { netTexture } from "../textures";
import { useWorld } from "../world";

/** Metres between two knots of the net. */
const KNOT = 0.13;
/** How far back the net leans out at the top. */
const TOP_DEPTH = 0.9;

type Vector = readonly [x: number, y: number, z: number];

/**
 * The net, for a goal on the +x line: back, roof and both sides, finely divided so it can bulge.
 * `anchored` holds the edges tied to the frame and the ground still.
 */
function netGeometry(): BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const slack: number[] = [];
  const indices: number[] = [];
  const half = GOAL.width / 2;
  const { height, depth } = GOAL;

  const panel = (
    a: Vector,
    b: Vector,
    c: Vector,
    d: Vector,
    wide: number,
    tall: number,
  ) => {
    const columns = 28;
    const rows = 12;
    const first = positions.length / 3;
    for (let row = 0; row <= rows; row += 1) {
      for (let column = 0; column <= columns; column += 1) {
        const u = column / columns;
        const v = row / rows;
        for (let axis = 0; axis < 3; axis += 1) {
          const bottom = a[axis]! * (1 - u) + b[axis]! * u;
          const top = d[axis]! * (1 - u) + c[axis]! * u;
          positions.push(bottom * (1 - v) + top * v);
        }
        uvs.push((u * wide) / KNOT, (v * tall) / KNOT);
        slack.push(
          Math.min(1, Math.sin(u * Math.PI) * 1.6) *
            Math.min(1, Math.sin(v * Math.PI) * 1.4),
        );
      }
    }
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        const corner = first + row * (columns + 1) + column;
        indices.push(
          corner,
          corner + 1,
          corner + columns + 2,
          corner,
          corner + columns + 2,
          corner + columns + 1,
        );
      }
    }
  };

  panel(
    [depth, 0, -half],
    [depth, 0, half],
    [TOP_DEPTH, height, half],
    [TOP_DEPTH, height, -half],
    GOAL.width,
    2.76,
  );
  panel(
    [0, height, -half],
    [0, height, half],
    [TOP_DEPTH, height, half],
    [TOP_DEPTH, height, -half],
    GOAL.width,
    TOP_DEPTH,
  );
  for (const side of [-half, half]) {
    panel(
      [0, 0, side],
      [depth, 0, side],
      [TOP_DEPTH, height, side],
      [0, height, side],
      depth,
      height,
    );
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setAttribute("slack", new Float32BufferAttribute(slack, 1));
  geometry.setIndex(indices);
  return geometry;
}

function Frame() {
  const post = GOAL.post;
  const half = GOAL.width / 2;
  return (
    <>
      {[-half, half].map((z) => (
        <mesh key={z} position={[0, GOAL.height / 2, z]} castShadow>
          <cylinderGeometry args={[post, post, GOAL.height, 14]} />
          <meshStandardMaterial color={colors.primary} roughness={0.35} />
        </mesh>
      ))}
      <mesh
        position={[0, GOAL.height, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        castShadow
      >
        <cylinderGeometry args={[post, post, GOAL.width + post * 2, 14]} />
        <meshStandardMaterial color={colors.primary} roughness={0.35} />
      </mesh>
      {[-half, half].map((z) => (
        <mesh
          key={z}
          position={[GOAL.depth / 2, 0.03, z]}
          rotation={[0, 0, Math.PI / 2]}
        >
          <cylinderGeometry args={[0.03, 0.03, GOAL.depth, 8]} />
          <meshStandardMaterial color={colors.outline} roughness={0.5} />
        </mesh>
      ))}
    </>
  );
}

/** How far the net is pushed out, in metres, `since` seconds after the ball hits it. */
function bulge(since: number): number {
  if (since < 0) return 0;
  const hit = Math.min(1, since / 0.09);
  return (
    hit *
    (0.62 * Math.exp(-since * 2.6) +
      0.12 * Math.exp(-since * 1.1) * Math.sin(since * 13))
  );
}

/** Both goals. The net at the attacking end catches the shot. */
export function Goals() {
  const { match } = useWorld();
  const built = useMemo(() => {
    const geometry = netGeometry();
    const texture = netTexture();
    const push = { value: 0 };
    const net = (moves: boolean) => {
      const material = new MeshBasicMaterial({
        color: colors.paper,
        map: texture,
        transparent: true,
        opacity: 0.62,
        side: DoubleSide,
        depthWrite: false,
      });
      if (!moves) return material;
      material.onBeforeCompile = (shader) => {
        shader.uniforms.push = push;
        shader.vertexShader = shader.vertexShader
          .replace(
            "#include <common>",
            "#include <common>\nattribute float slack;\nuniform float push;",
          )
          .replace(
            "#include <begin_vertex>",
            /* glsl */ `
            #include <begin_vertex>
            vec3 hit = vec3( 1.3, ${SHOT.target.y.toFixed(2)}, ${SHOT.target.z.toFixed(2)} );
            float reach = exp( - dot( position - hit, position - hit ) * 0.9 );
            transformed += vec3( 0.95, 0.25, 0.18 ) * push * slack * ( reach + 0.12 );`,
          );
      };
      return material;
    };
    return { geometry, texture, push, still: net(false), live: net(true) };
  }, []);
  useEffect(
    () => () => {
      for (const resource of [
        built.geometry,
        built.texture,
        built.still,
        built.live,
      ])
        resource.dispose();
    },
    [built],
  );
  useFrame(() => {
    built.push.value = bulge(sinceGoal(match) + 0.02);
  });

  return (
    <>
      <group position={[PITCH.halfLength, 0, 0]}>
        <Frame />
        <mesh
          geometry={built.geometry}
          material={built.live}
          frustumCulled={false}
        />
      </group>
      <group position={[-PITCH.halfLength, 0, 0]} rotation={[0, Math.PI, 0]}>
        <Frame />
        <mesh geometry={built.geometry} material={built.still} />
      </group>
    </>
  );
}
