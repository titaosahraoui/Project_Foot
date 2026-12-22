import { marketing } from "@footconnect/ui";
import { useEffect, useMemo } from "react";
import { Color, MeshStandardMaterial, type Texture } from "three";
import { PITCH } from "@/lib/match/pitch";
import { FLAT } from "../sceneLayout";
import { grassTexture } from "../textures";

/** The markings of a full-size Pitch, drawn from their real dimensions so the lines stay sharp. */
const MARKINGS = /* glsl */ `
float stroke( float distance, float soft ) {
  return 1.0 - smoothstep( 0.06 - soft, 0.06 + soft, abs( distance ) );
}

float markings( vec2 p, float soft ) {
  vec2 a = abs( p );
  // Distance in from the goal line, and across from the middle: both ends are the same.
  vec2 q = vec2( ${PITCH.halfLength.toFixed(1)} - a.x, a.y );
  float inside = step( -0.12, q.x ) * step( a.y, ${PITCH.halfWidth.toFixed(1)} + 0.12 );

  float line = stroke( max( - q.x, a.y - ${PITCH.halfWidth.toFixed(1)} ), soft );
  line = max( line, stroke( p.x, soft ) );
  line = max( line, stroke( length( p ) - ${PITCH.centreCircle}, soft ) );
  line = max( line, 1.0 - smoothstep( 0.16, 0.16 + soft, length( p ) ) );
  line = max( line, stroke( max( q.x - ${PITCH.penaltyArea.depth}, q.y - ${PITCH.penaltyArea.halfWidth} ), soft ) );
  line = max( line, stroke( max( q.x - ${PITCH.goalArea.depth}, q.y - ${PITCH.goalArea.halfWidth} ), soft ) );
  float spot = length( vec2( q.x - ${PITCH.penaltySpot.toFixed(1)}, q.y ) );
  line = max( line, 1.0 - smoothstep( 0.14, 0.14 + soft, spot ) );
  line = max( line, stroke( spot - ${PITCH.centreCircle}, soft ) * step( ${PITCH.penaltyArea.depth}, q.x ) );
  line = max( line, stroke( length( q - vec2( 0.0, ${PITCH.halfWidth.toFixed(1)} ) ) - 1.0, soft ) );
  return line * inside;
}
`;

function turfMaterial(grass: Texture): MeshStandardMaterial {
  const [dark, light] = marketing.scene.turf;
  const material = new MeshStandardMaterial({ roughness: 0.92, metalness: 0 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.grass = { value: grass };
    shader.uniforms.darkStripe = { value: new Color(dark) };
    shader.uniforms.lightStripe = { value: new Color(light) };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vGround;")
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvGround = vec2( position.x, - position.y );",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>\nvarying vec2 vGround;\nuniform sampler2D grass;\nuniform vec3 darkStripe;\nuniform vec3 lightStripe;\n${MARKINGS}`,
      )
      .replace(
        "#include <map_fragment>",
        /* glsl */ `
        float soft = max( length( fwidth( vGround ) ) * 0.6, 0.008 );
        // Mown in stripes across the Pitch, with a fainter pass along it.
        float across = sin( vGround.x * 3.14159 / ( ${PITCH.length.toFixed(1)} / 18.0 ) );
        float edge = 0.04 + soft * 0.6;
        float stripe = smoothstep( - edge, edge, across );
        float along = smoothstep( - 0.1, 0.1, sin( vGround.y * 3.14159 / 5.667 ) );
        vec3 green = mix( darkStripe, lightStripe, stripe * 0.82 + along * 0.18 );
        float fine = texture2D( grass, vGround * 0.85 ).r;
        float coarse = texture2D( grass, vGround * 0.13 + 0.31 ).r;
        float broad = texture2D( grass, vGround * 0.021 ).r;
        float near = exp( - length( vViewPosition ) * 0.022 );
        green *= 0.86 + ( fine - 0.5 ) * 1.5 * near + ( coarse - 0.5 ) * 0.42 + ( broad - 0.5 ) * 0.5;
        // Worn in front of the goals and on the centre spot.
        float worn = exp( - length( vec2( ( ${PITCH.halfLength.toFixed(1)} - abs( vGround.x ) ) * 0.5 - 1.2, vGround.y * 0.42 ) ) );
        green = mix( green, green * vec3( 1.25, 1.05, 0.8 ), worn * 0.45 );
        float paint = markings( vGround, soft );
        // The run-off outside the lines is a shade darker.
        float outside = step( ${PITCH.halfLength.toFixed(1)} + 0.1, abs( vGround.x ) ) + step( ${PITCH.halfWidth.toFixed(1)} + 0.1, abs( vGround.y ) );
        green *= mix( 1.0, 0.72, clamp( outside, 0.0, 1.0 ) );
        // The lamps are aimed at the middle: the light falls away towards the corners.
        green *= 1.08 - 0.34 * smoothstep( 0.25, 1.15, length( vGround / vec2( 60.0, 42.0 ) ) );
        diffuseColor.rgb = mix( green, vec3( 0.86, 0.9, 0.86 ) * ( 0.84 + fine * 0.3 ), paint * 0.93 );`,
      );
  };
  return material;
}

/** The Pitch and its run-off, up to the front of the stands. */
export function Turf() {
  const built = useMemo(() => {
    const grass = grassTexture();
    return { grass, material: turfMaterial(grass) };
  }, []);
  useEffect(
    () => () => {
      built.grass.dispose();
      built.material.dispose();
    },
    [built],
  );

  return (
    <mesh rotation={FLAT} material={built.material} receiveShadow>
      <planeGeometry args={[PITCH.length + 18, PITCH.width + 18]} />
    </mesh>
  );
}
