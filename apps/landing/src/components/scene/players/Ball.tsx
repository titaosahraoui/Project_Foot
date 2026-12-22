import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { MeshPhysicalMaterial, Quaternion, Vector3, type Mesh } from "three";
import { BALL_RADIUS } from "@/lib/match/pitch";
import { useWorld } from "../world";

/**
 * The 32 panels of a match ball, worked out in the shader so the seams stay sharp at any distance:
 * 12 pentagons on the corners of an icosahedron and 20 hexagons on its faces. A point on the ball
 * belongs to the panel whose flat side it would touch first, and a seam is where two tie.
 */
const PANELS = /* glsl */ `
const float PHI = 1.618034;
// A pentagon's side sits further from the centre than a hexagon's: 2.2673 / 2.3274 edge lengths.
const float PENTAGON = 0.9742;

void offer( float d, float isPentagon, inout float first, inout float second, inout float pentagon ) {
  if ( d > first ) { second = first; first = d; pentagon = isPentagon; }
  else if ( d > second ) second = d;
}

void nearestPanel( vec3 p, out float first, out float second, out float pentagon ) {
  first = -1.0;
  second = -1.0;
  pentagon = 0.0;
  for ( int i = 0; i < 4; i ++ ) {
    float s = ( i & 1 ) == 0 ? 1.0 : -1.0;
    float t = ( i & 2 ) == 0 ? 1.0 : -1.0;
    // Corners of the icosahedron: (0, 1, phi), turned round the three axes.
    vec3 corner = normalize( vec3( 0.0, s, t * PHI ) );
    offer( dot( p, corner ) * PENTAGON, 1.0, first, second, pentagon );
    offer( dot( p, corner.zxy ) * PENTAGON, 1.0, first, second, pentagon );
    offer( dot( p, corner.yzx ) * PENTAGON, 1.0, first, second, pentagon );
    // Centres of its faces: (0, phi, 1/phi), turned the same way, and (1, 1, 1).
    vec3 face = normalize( vec3( 0.0, s * PHI, t / PHI ) );
    offer( dot( p, face ), 0.0, first, second, pentagon );
    offer( dot( p, face.zxy ), 0.0, first, second, pentagon );
    offer( dot( p, face.yzx ), 0.0, first, second, pentagon );
    vec3 diagonal = normalize( vec3( s, t, 1.0 ) );
    offer( dot( p, diagonal ), 0.0, first, second, pentagon );
    offer( - dot( p, diagonal ), 0.0, first, second, pentagon );
  }
}
`;

function ballMaterial(): MeshPhysicalMaterial {
  const material = new MeshPhysicalMaterial({
    color: "#ffffff",
    roughness: 0.42,
    clearcoat: 0.5,
    clearcoatRoughness: 0.35,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vOnBall;")
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvOnBall = position;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>\nvarying vec3 vOnBall;\n${PANELS}`,
      )
      .replace(
        "#include <map_fragment>",
        /* glsl */ `
        float panelFirst;
        float panelSecond;
        float pentagon;
        nearestPanel( normalize( vOnBall ), panelFirst, panelSecond, pentagon );
        float gap = panelFirst - panelSecond;
        float soft = fwidth( gap ) + 0.0015;
        float seam = 1.0 - smoothstep( 0.006, 0.006 + soft, gap );
        // Panels swell between their seams.
        float swell = smoothstep( 0.0, 0.05, gap );
        vec3 panel = mix( vec3( 0.93, 0.95, 0.92 ), vec3( 0.022, 0.03, 0.022 ), pentagon );
        diffuseColor.rgb = panel * mix( 0.62, 1.0, swell );
        diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.03 ), seam * 0.9 );`,
      );
  };
  return material;
}

const axis = new Vector3();
const roll = new Quaternion();

/** The match ball. It rolls as far as it travels and spins in flight. */
export function Ball() {
  const { match } = useWorld();
  const mesh = useRef<Mesh>(null);
  const last = useRef({ x: 0, z: 0 });
  const material = useMemo(ballMaterial, []);
  useEffect(() => () => material.dispose(), [material]);

  useFrame(() => {
    if (!mesh.current) return;
    const { x, y, z } = match.ball;
    const dx = x - last.current.x;
    const dz = z - last.current.z;
    last.current = { x, z };
    const distance = Math.hypot(dx, dz);
    if (distance > 1e-5 && distance < 3) {
      axis.set(dz / distance, 0, -dx / distance);
      mesh.current.quaternion.premultiply(
        roll.setFromAxisAngle(
          axis,
          distance / BALL_RADIUS / (y > 0.3 ? 2.5 : 1),
        ),
      );
    }
    mesh.current.position.set(x, y, z);
  });

  return (
    <mesh ref={mesh} material={material} castShadow>
      <sphereGeometry args={[BALL_RADIUS, 40, 28]} />
    </mesh>
  );
}
