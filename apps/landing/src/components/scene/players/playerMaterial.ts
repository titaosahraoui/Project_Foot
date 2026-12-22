import {
  MeshDepthMaterial,
  MeshStandardMaterial,
  Vector2,
  type DataTexture,
  type Texture,
  type WebGLProgramParametersWithUniforms,
} from "three";

/**
 * The people's materials. Every bone of every person is one texture, a row per person, so a whole
 * Team is drawn in one call and moves on the GPU. `person` is the row an instance reads.
 */
const BONES = /* glsl */ `
uniform highp sampler2D boneRows;
attribute vec4 skinIndex;
attribute vec4 skinWeight;
attribute float person;

vec4 boneRow( float bone, int row ) {
  return texelFetch( boneRows, ivec2( int( bone + 0.5 ) * 3 + row, int( person + 0.5 ) ), 0 );
}
`;

const BLEND_BONES = /* glsl */ `
vec4 bone0 = vec4( 0.0 );
vec4 bone1 = vec4( 0.0 );
vec4 bone2 = vec4( 0.0 );
for ( int slot = 0; slot < 4; slot ++ ) {
  float share = skinWeight[ slot ];
  if ( share <= 0.0 ) continue;
  bone0 += share * boneRow( skinIndex[ slot ], 0 );
  bone1 += share * boneRow( skinIndex[ slot ], 1 );
  bone2 += share * boneRow( skinIndex[ slot ], 2 );
}
#include <uv_vertex>
`;

const POSITION = /* glsl */ `
vec4 resting = vec4( position, 1.0 );
vec3 transformed = vec3( dot( bone0, resting ), dot( bone1, resting ), dot( bone2, resting ) );
`;

/**
 * Someone who runs right past the lens dissolves instead of filling the picture. The pattern is
 * per-pixel noise, so it needs no transparency sorting.
 */
const DISSOLVE_VERTEX = /* glsl */ `
#include <project_vertex>
vec4 hip = vec4( 0.0, 1.0, 0.0, 1.0 );
vec3 stands = vec3( dot( boneRow( 0.0, 0 ), hip ), dot( boneRow( 0.0, 1 ), hip ), dot( boneRow( 0.0, 2 ), hip ) );
vPresence = smoothstep( 2.6, 4.6, distance( stands, cameraPosition ) );
`;

const DISSOLVE_FRAGMENT = /* glsl */ `
if ( vPresence < 0.999 && fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) >= vPresence ) discard;
`;

function dissolve(shader: WebGLProgramParametersWithUniforms): void {
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", "#include <common>\nvarying float vPresence;")
    .replace("#include <project_vertex>", DISSOLVE_VERTEX);
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", "#include <common>\nvarying float vPresence;")
    .replace(
      "#include <map_fragment>",
      `${DISSOLVE_FRAGMENT}\n#include <map_fragment>`,
    );
}

function skin(
  shader: WebGLProgramParametersWithUniforms,
  bones: DataTexture,
): void {
  shader.uniforms.boneRows = { value: bones };
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", `#include <common>\n${BONES}`)
    .replace("#include <uv_vertex>", BLEND_BONES)
    .replace("#include <begin_vertex>", POSITION);
}

const NORMAL = /* glsl */ `
vec3 objectNormal = normalize( vec3( dot( bone0.xyz, normal ), dot( bone1.xyz, normal ), dot( bone2.xyz, normal ) ) );
`;

/** Skin is the only saturated thing on the body texture: boots, soles and cloth are grey. */
const TINT_SKIN = /* glsl */ `
float brightest = max( diffuseColor.r, max( diffuseColor.g, diffuseColor.b ) );
float dullest = min( diffuseColor.r, min( diffuseColor.g, diffuseColor.b ) );
float bare = smoothstep( 0.25, 0.5, ( brightest - dullest ) / max( brightest, 0.001 ) );
diffuseColor.rgb *= mix( vec3( 1.0 ), vSkin, bare );
`;

const KIT = /* glsl */ `
#include <map_fragment>
vec3 region = texture2D( kitMask, vMapUv ).rgb;
float cloth = clamp( region.r + region.g + region.b, 0.0, 1.0 );
vec3 dye = ( vShirt * region.r + vShorts * region.g + vTrim * region.b ) / max( cloth, 0.001 );

// The number on the back, painted upside down in the texture like the rest of the shirt.
vec2 back = ( vec2( 0.5667, 0.3700 ) - vMapUv ) / vec2( 0.1333, 0.1720 );
if ( vNumber > 0.5 && back.x > 0.0 && back.x < 1.0 && back.y > 0.0 && back.y < 1.0 ) {
  float tens = floor( vNumber / 10.0 );
  float units = mod( vNumber, 10.0 );
  float column = tens > 0.5 ? back.x * 2.0 : back.x * 2.0 - 0.5;
  float digit = tens > 0.5 && column < 1.0 ? tens : units;
  float within = tens > 0.5 ? fract( column ) : column;
  if ( within > 0.0 && within < 1.0 ) {
    float ink = texture2D( digits, vec2( ( digit + within ) / 10.0, 1.0 - back.y ) ).r;
    dye = mix( dye, vTrim, ink * region.r );
  }
}
vec3 plain = diffuseColor.rgb;
${TINT_SKIN}
diffuseColor.rgb = mix( diffuseColor.rgb, plain * dye * 1.25, cloth );
`;

const PEOPLE_VERTEX = /* glsl */ `
attribute vec3 shirt;
attribute vec3 shorts;
attribute vec3 trim;
attribute vec3 skinTone;
attribute float shirtNumber;
varying vec3 vShirt;
varying vec3 vShorts;
varying vec3 vTrim;
varying vec3 vSkin;
varying float vNumber;
`;

const PEOPLE_FRAGMENT = /* glsl */ `
uniform sampler2D kitMask;
uniform sampler2D digits;
varying vec3 vShirt;
varying vec3 vShorts;
varying vec3 vTrim;
varying vec3 vSkin;
varying float vNumber;
`;

export function bodyMaterial(
  bones: DataTexture,
  textures: { color: Texture; mask: Texture; normal: Texture; digits: Texture },
): MeshStandardMaterial {
  const material = new MeshStandardMaterial({
    map: textures.color,
    normalMap: textures.normal,
    normalScale: new Vector2(0.9, 0.9),
    roughness: 0.74,
    metalness: 0,
  });
  material.onBeforeCompile = (shader) => {
    skin(shader, bones);
    dissolve(shader);
    shader.uniforms.kitMask = { value: textures.mask };
    shader.uniforms.digits = { value: textures.digits };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${PEOPLE_VERTEX}`)
      .replace(
        "#include <beginnormal_vertex>",
        `${NORMAL}
        vShirt = shirt; vShorts = shorts; vTrim = trim; vSkin = skinTone; vNumber = shirtNumber;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${PEOPLE_FRAGMENT}`)
      .replace("#include <map_fragment>", KIT);
  };
  return material;
}

export function headMaterial(
  bones: DataTexture,
  faces: Texture,
): MeshStandardMaterial {
  const material = new MeshStandardMaterial({
    map: faces,
    roughness: 0.62,
    metalness: 0,
  });
  material.onBeforeCompile = (shader) => {
    skin(shader, bones);
    dissolve(shader);
    shader.vertexShader = shader.vertexShader.replace(
      "#include <beginnormal_vertex>",
      NORMAL,
    );
  };
  return material;
}

/** Draws the people into the floodlights' shadow map in their current pose. */
export function shadowMaterial(bones: DataTexture): MeshDepthMaterial {
  const material = new MeshDepthMaterial();
  material.onBeforeCompile = (shader) => skin(shader, bones);
  return material;
}
