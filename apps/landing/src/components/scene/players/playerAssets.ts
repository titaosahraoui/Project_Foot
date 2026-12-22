import { useLoader } from "@react-three/fiber";
import { useMemo } from "react";
import {
  SRGBColorSpace,
  TextureLoader,
  type AnimationClip,
  type Bone,
  type BufferGeometry,
  type SkinnedMesh,
  type Texture,
} from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import {
  GLTFLoader,
  type GLTF,
} from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  blendClip,
  bonePosition,
  createPose,
  writeBones,
  type Clip,
  type Rig,
} from "@/lib/match/skeleton";

/**
 * The people: one body, seven heads, one 22-bone rig and its motion-capture clips. How the files were
 * made, and their licences, are in `public/models/CREDITS.md`.
 */
const FPS = 30;

export type ClipName =
  | "idle"
  | "ready"
  | "walk"
  | "jog"
  | "run"
  | "sprint"
  | "stop"
  | "kick"
  | "pass"
  | "dive"
  | "cheerA"
  | "cheerB"
  | "cheerC";

const ONCE: readonly string[] = ["stop", "kick", "pass", "dive"];

/** The speeds the running clips were captured at, in m/s. */
export const GAIT_SPEEDS = {
  walk: 1.4,
  jog: 2.41,
  run: 3.07,
  sprint: 5.84,
} as const;

export type PlayerAssets = {
  rig: Rig;
  clips: Record<ClipName, Clip>;
  body: BufferGeometry;
  heads: Record<string, BufferGeometry>;
  textures: { color: Texture; mask: Texture; normal: Texture; heads: Texture };
};

const FILES = [
  "/models/kit-color.webp",
  "/models/kit-mask.webp",
  "/models/kit-normal.webp",
  "/models/heads.webp",
];

export function preloadPlayers(): void {
  useLoader.preload(GLTFLoader, "/models/players.glb", withMeshopt);
  useLoader.preload(TextureLoader, FILES);
}

export function withMeshopt(loader: GLTFLoader): void {
  loader.setMeshoptDecoder(MeshoptDecoder);
}

/** Resamples a clip's tracks into one flat array per clip, 30 frames a second. */
function readClip(
  source: AnimationClip,
  rig: Rig,
  rest: readonly Bone[],
): Clip {
  const frames = Math.round(source.duration * FPS) + 1;
  const bones = rig.names.length;
  const rotations = new Float32Array(frames * bones * 4);
  const hips = new Float32Array(frames * 3);

  rig.names.forEach((name, bone) => {
    const track = source.tracks.find(
      (candidate) => candidate.name === `${name}.quaternion`,
    );
    // The keyframe interpolant normalises compressed values for us.
    const sampler = track?.InterpolantFactoryMethodLinear();
    for (let frame = 0; frame < frames; frame += 1) {
      const value: ArrayLike<number> = sampler
        ? sampler.evaluate(frame / FPS)
        : rest[bone]!.quaternion.toArray();
      for (let axis = 0; axis < 4; axis += 1)
        rotations[(frame * bones + bone) * 4 + axis] = value[axis]!;
    }
  });
  const position = source.tracks.find(
    (candidate) => candidate.name === `${rig.names[0]}.position`,
  );
  const sampler = position?.InterpolantFactoryMethodLinear();
  for (let frame = 0; frame < frames; frame += 1) {
    const value: ArrayLike<number> = sampler
      ? sampler.evaluate(frame / FPS)
      : rest[0]!.position.toArray();
    for (let axis = 0; axis < 3; axis += 1)
      hips[frame * 3 + axis] = value[axis]!;
  }

  const clip: Clip = {
    frames,
    fps: FPS,
    loops: !ONCE.includes(source.name),
    rotations,
    hips,
    stride: 0,
    leftForward: 0,
  };
  if (source.name in GAIT_SPEEDS) {
    clip.stride =
      GAIT_SPEEDS[source.name as keyof typeof GAIT_SPEEDS] *
      ((frames - 1) / FPS);
    clip.leftForward = findLeftForward(clip, rig);
  }
  return clip;
}

/** Where in a gait's cycle the left foot is furthest ahead of the right. */
function findLeftForward(clip: Clip, rig: Rig): number {
  const pose = createPose(rig.names.length);
  const scratch = new Float32Array(rig.names.length * 12);
  const left = rig.names.indexOf("LFoot");
  const right = rig.names.indexOf("RFoot");
  let best = 0;
  let furthest = -Infinity;
  for (let frame = 0; frame < clip.frames - 1; frame += 1) {
    blendClip(pose, clip, frame / FPS, 1);
    writeBones(
      rig,
      pose,
      { x: 0, y: 0, z: 0, heading: 0, lean: 0 },
      { yaw: 0, neck: -1, head: -1 },
      scratch,
      0,
    );
    const ahead = bonePosition(left)[2] - bonePosition(right)[2];
    if (ahead > furthest) {
      furthest = ahead;
      best = frame / (clip.frames - 1);
    }
  }
  return best;
}

function read(
  gltf: GLTF,
  [color, mask, normal, heads]: Texture[],
): PlayerAssets {
  const meshes: SkinnedMesh[] = [];
  gltf.scene.traverse((object) => {
    if ((object as SkinnedMesh).isSkinnedMesh)
      meshes.push(object as SkinnedMesh);
  });
  const { skeleton } = meshes[0]!;
  // Parents before children, whatever order the file lists the joints in.
  const depth = (bone: Bone): number =>
    (bone.parent as Bone | null)?.isBone ? depth(bone.parent as Bone) + 1 : 0;
  const order = skeleton.bones
    .map((bone, index) => ({ bone, index }))
    .sort((a, b) => depth(a.bone) - depth(b.bone));
  const bones = order.map(({ bone }) => bone);
  const rig: Rig = {
    names: bones.map((bone) => bone.name),
    parents: bones.map((bone) => bones.indexOf(bone.parent as Bone)),
    offsets: new Float32Array(bones.flatMap((bone) => bone.position.toArray())),
    inverseBinds: new Float32Array(
      order.flatMap(({ index }) => [...skeleton.boneInverses[index]!.elements]),
    ),
  };
  // Vertices name joints in the file's order.
  const place = new Map(order.map(({ index }, position) => [index, position]));
  const geometry = (name: string): BufferGeometry => {
    const mesh = meshes.find((candidate) => candidate.name === name)!;
    const own = mesh.geometry.clone();
    const joints = own.getAttribute("skinIndex").clone();
    for (let vertex = 0; vertex < joints.count; vertex += 1) {
      for (let slot = 0; slot < 4; slot += 1) {
        joints.setComponent(
          vertex,
          slot,
          place.get(joints.getComponent(vertex, slot)) ?? 0,
        );
      }
    }
    own.setAttribute("skinIndex", joints);
    return own;
  };

  const clips = Object.fromEntries(
    gltf.animations.map((animation) => [
      animation.name,
      readClip(animation, rig, bones),
    ]),
  ) as Record<ClipName, Clip>;

  for (const texture of [color!, mask!, normal!, heads!]) {
    texture.flipY = false;
    texture.anisotropy = 4;
    texture.needsUpdate = true;
  }
  color!.colorSpace = SRGBColorSpace;
  heads!.colorSpace = SRGBColorSpace;

  return {
    rig,
    clips,
    body: geometry("body"),
    heads: Object.fromEntries(
      meshes
        .filter(({ name }) => name.startsWith("head_"))
        .map(({ name }) => [name.slice(5), geometry(name)]),
    ),
    textures: { color: color!, mask: mask!, normal: normal!, heads: heads! },
  };
}

export function usePlayerAssets(): PlayerAssets {
  const gltf = useLoader(GLTFLoader, "/models/players.glb", withMeshopt);
  const textures = useLoader(TextureLoader, FILES);
  return useMemo(() => read(gltf, textures), [gltf, textures]);
}
