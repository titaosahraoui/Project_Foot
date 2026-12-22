import { marketing } from "@footconnect/ui";
import { useFrame, useLoader } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  Quaternion,
  Sphere,
  Vector3,
  type Mesh,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { ramp } from "@/lib/match/pitch";
import { sinceGoal } from "@/lib/match/match";
import { SHOT } from "@/lib/match/passage";
import { random, seatsIn, TIERS, type Seat } from "@/lib/stadiumRing";
import { withMeshopt } from "../players/playerAssets";
import { useWorld } from "../world";

const FILE = "/models/crowd.glb";

export function preloadCrowd(): void {
  useLoader.preload(GLTFLoader, FILE, withMeshopt);
}

/** Pieces the crowd is cut into, so the stands behind the camera are not drawn. */
const SECTORS = 14;

/**
 * Four poses in one mesh: seated, and how far each vertex moves to stand, clap or leap. The colour
 * channel says what a vertex is, so the shader dresses everyone differently.
 */
function posed(mesh: Mesh): BufferGeometry {
  mesh.updateWorldMatrix(true, false);
  const source = mesh.geometry;
  const geometry = new BufferGeometry();
  geometry.setIndex(source.index);
  const position = source.getAttribute("position");
  const point = new Vector3();
  const seated: number[] = [];
  for (let vertex = 0; vertex < position.count; vertex += 1) {
    point.fromBufferAttribute(position, vertex).applyMatrix4(mesh.matrixWorld);
    seated.push(...point.toArray());
  }
  geometry.setAttribute("position", new Float32BufferAttribute(seated, 3));
  const names = ["toStand", "toClap", "toLeap"];
  // A move is a direction: it is scaled and turned like the mesh, but not shifted.
  const moveOnly = mesh.matrixWorld.clone().setPosition(0, 0, 0);
  source.morphAttributes.position?.forEach((move, index) => {
    const moves: number[] = [];
    for (let vertex = 0; vertex < move.count; vertex += 1) {
      point.fromBufferAttribute(move, vertex).applyMatrix4(moveOnly);
      moves.push(...point.toArray());
    }
    geometry.setAttribute(names[index]!, new Float32BufferAttribute(moves, 3));
  });
  const code = source.getAttribute("color");
  geometry.setAttribute(
    "part",
    new Float32BufferAttribute(
      Array.from({ length: code.count }, (_, vertex) => code.getX(vertex)),
      1,
    ),
  );
  return geometry;
}

const VERTEX = /* glsl */ `
attribute vec3 toStand;
attribute vec3 toClap;
attribute vec3 toLeap;
attribute float part;
attribute vec4 person;
attribute vec3 top;
uniform float time;
uniform float joy;
varying vec3 vDressed;

const vec3 SKINS[ 4 ] = vec3[]( vec3( 0.52, 0.3, 0.19 ), vec3( 0.38, 0.2, 0.12 ), vec3( 0.62, 0.38, 0.26 ), vec3( 0.16, 0.08, 0.05 ) );
const vec3 LEGS[ 3 ] = vec3[]( vec3( 0.03, 0.045, 0.08 ), vec3( 0.025, 0.027, 0.026 ), vec3( 0.16, 0.13, 0.09 ) );

vec3 dress() {
  vec3 worn = vec3( 0.05 );
  if ( part < 0.12 ) worn = SKINS[ int( person.y * 3.99 ) ];
  else if ( part < 0.37 ) worn = vec3( 0.022, 0.015, 0.012 ) * ( 0.6 + person.z * 1.6 );
  else if ( part < 0.62 ) worn = top;
  else if ( part < 0.87 ) worn = LEGS[ int( person.z * 2.99 ) ];
  return worn;
}
`;

const POSE = /* glsl */ `
vDressed = dress() * person.w;
float eager = person.x;
// Everyone reacts, but not at the same instant.
float up = smoothstep( eager * 0.55, eager * 0.55 + 0.4, joy );
float standing = max( step( 0.86, person.z ), up );
float beat = 0.5 + 0.5 * sin( time * ( 6.0 + eager * 5.0 ) + eager * 60.0 );
float clapping = step( 0.62, person.y ) * ( 1.0 - up ) * smoothstep( 0.35, 0.65, sin( time * 0.35 + eager * 30.0 ) );
vec3 still = toStand * standing;
vec3 transformed = position + mix( still, toClap, clapping * standing * beat );
transformed = mix( transformed, position + toLeap, up * ( 0.45 + 0.55 * beat ) );
transformed.y += up * beat * 0.2;
transformed.x += sin( time * ( 0.7 + eager ) + eager * 50.0 ) * 0.035 * smoothstep( 0.5, 1.4, transformed.y );
`;

type Uniforms = { time: { value: number }; joy: { value: number } };

function crowdMaterial(uniforms: Uniforms): MeshLambertMaterial {
  const material = new MeshLambertMaterial({ flatShading: true });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${VERTEX}`)
      .replace("#include <begin_vertex>", POSE);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vDressed;")
      .replace("#include <map_fragment>", "diffuseColor.rgb = vDressed;");
  };
  return material;
}

/** The people in `seats`, drawn with one body shape. */
function section(
  body: BufferGeometry,
  seats: readonly Seat[],
  material: MeshLambertMaterial,
  next: () => number,
): InstancedMesh {
  const geometry = body.clone();
  const mesh = new InstancedMesh(geometry, material, seats.length);
  const people = new Float32Array(seats.length * 4);
  const tops = new Float32Array(seats.length * 3);
  const matrix = new Matrix4();
  const turn = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const color = new Color();
  const { crowd } = marketing.scene;
  seats.forEach((seat, index) => {
    turn.setFromAxisAngle(
      up,
      Math.atan2(-seat.nx, -seat.nz) + (next() - 0.5) * 0.5,
    );
    const size = 0.94 + next() * 0.12;
    matrix.compose(
      new Vector3(seat.x, seat.y, seat.z),
      turn,
      new Vector3(size, size, size),
    );
    mesh.setMatrixAt(index, matrix);
    // How quick to react, skin, trousers, and how much light reaches the row.
    people.set(
      [
        next(),
        next(),
        next(),
        (0.62 - seat.depth * 0.34) * (0.8 + next() * 0.4),
      ],
      index * 4,
    );
    color.set(crowd[Math.floor(next() * crowd.length)]!);
    tops.set(color.toArray(), index * 3);
  });
  geometry.setAttribute("person", new InstancedBufferAttribute(people, 4));
  geometry.setAttribute("top", new InstancedBufferAttribute(tops, 3));
  mesh.computeBoundingSphere();
  if (mesh.boundingSphere)
    mesh.boundingSphere = new Sphere(
      mesh.boundingSphere.center,
      mesh.boundingSphere.radius + 2,
    );
  return mesh;
}

/** The crowd: seated through open play, restless in the attack, and on its feet for the goal. */
export function Crowd({ size, detailed }: { size: number; detailed: boolean }) {
  const gltf = useLoader(GLTFLoader, FILE, withMeshopt);
  const { match } = useWorld();

  const built = useMemo(() => {
    const find = (name: string) =>
      posed(gltf.scene.getObjectByName(name) as Mesh);
    const near = [find("man"), find("woman")];
    const far = [find("man_far"), find("woman_far")];
    const uniforms: Uniforms = { time: { value: 0 }, joy: { value: 0 } };
    const material = crowdMaterial(uniforms);
    const next = random(1962);
    const tiers = TIERS.map(seatsIn);
    const fill = size / tiers.reduce((total, seats) => total + seats.length, 0);

    const meshes = tiers.flatMap((seats, tier) => {
      const sectors = Array.from({ length: SECTORS * 2 * 2 }, (): Seat[] => []);
      for (const seat of seats) {
        // Fuller at the front, where the camera is close.
        if (
          next() >
          fill * (1.5 - seat.depth * 0.9) * (tier === 0 ? 1.25 : 0.85)
        )
          continue;
        const sector = Math.floor(
          ((Math.atan2(seat.z, seat.x) / (Math.PI * 2) + 0.5) % 1) * SECTORS,
        );
        const close = detailed && tier === 0 && seat.depth < 0.35 ? 1 : 0;
        const woman = next() < 0.38 ? 1 : 0;
        sectors[(sector * 2 + close) * 2 + woman]!.push(seat);
      }
      return sectors.flatMap((people, index) => {
        if (people.length === 0) return [];
        const bodies = Math.floor(index / 2) % 2 === 1 ? near : far;
        return [section(bodies[index % 2]!, people, material, next)];
      });
    });
    const dispose = () => {
      for (const mesh of meshes) {
        mesh.geometry.dispose();
        mesh.dispose();
      }
      for (const body of [...near, ...far]) body.dispose();
      material.dispose();
    };
    return { meshes, uniforms, dispose };
  }, [gltf, size, detailed]);
  useEffect(() => built.dispose, [built]);

  useFrame((_, delta) => {
    const goal = sinceGoal(match);
    const rising =
      match.passage === "attack" ? ramp(match.t, 3, SHOT.at) * 0.34 : 0;
    const target = goal > 0 ? 1 : rising;
    built.uniforms.joy.value +=
      (target - built.uniforms.joy.value) *
      (1 - Math.exp(-(goal > 0 ? 3.2 : 1.6) * Math.min(delta, 0.05)));
    built.uniforms.time.value = match.clock;
  });

  return (
    <>
      {built.meshes.map((mesh) => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
    </>
  );
}
