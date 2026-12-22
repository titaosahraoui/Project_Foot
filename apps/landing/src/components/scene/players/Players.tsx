import { marketing } from "@footconnect/ui";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
  BufferAttribute,
  Color,
  DataTexture,
  FloatType,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  NearestFilter,
  RGBAFormat,
  type BufferGeometry,
  type Material,
} from "three";
import { clamp } from "@/lib/match/pitch";
import type { Match, Mover } from "@/lib/match/match";
import { sinceGoal } from "@/lib/match/match";
import { bearing } from "@/lib/match/passage";
import { PEOPLE } from "@/lib/match/people";
import {
  blendClip,
  createPose,
  gaitsAt,
  writeBones,
  type Gait,
  type Pose,
} from "@/lib/match/skeleton";
import { digitsTexture } from "../textures";
import { useWorld } from "../world";
import {
  GAIT_SPEEDS,
  usePlayerAssets,
  type ClipName,
  type PlayerAssets,
} from "./playerAssets";
import { bodyMaterial, headMaterial, shadowMaterial } from "./playerMaterial";

/**
 * The eight faces: the head model, its cell in the 4×2 atlas, and the skin tone of the arms and legs
 * as a multiple of the one painted on the body texture (linear light).
 */
const FACES: readonly {
  head: string;
  cell: number;
  tone: readonly [number, number, number];
}[] = [
  { head: "short", cell: 0, tone: [1.32, 1.42, 1.62] },
  { head: "short", cell: 1, tone: [1.36, 1.42, 1.66] },
  { head: "dreads", cell: 2, tone: [1, 1, 1] },
  { head: "crop", cell: 3, tone: [0.38, 0.36, 0.38] },
  { head: "wavy", cell: 4, tone: [1.2, 1.28, 1.6] },
  { head: "fade", cell: 5, tone: [1.12, 1.15, 1.26] },
  { head: "thick", cell: 6, tone: [1.3, 1.36, 1.24] },
  { head: "curls", cell: 7, tone: [0.64, 0.66, 0.7] },
];

function kitOf(index: number): { shirt: string; shorts: string; trim: string } {
  const { kits } = marketing.scene;
  const person = PEOPLE[index]!;
  if (person.side === "referee") return kits.referee;
  if (person.keeper)
    return person.side === "home" ? kits.homeKeeper : kits.awayKeeper;
  return kits[person.side];
}

/** One instance per person in `people`, each reading its own row of the bone texture. */
function instanced(
  source: BufferGeometry,
  people: readonly number[],
): InstancedBufferGeometry {
  const geometry = new InstancedBufferGeometry();
  geometry.setIndex(source.index);
  for (const [name, attribute] of Object.entries(source.attributes))
    geometry.setAttribute(name, attribute);
  geometry.instanceCount = people.length;

  const each = (size: number, read: (person: number) => readonly number[]) =>
    new InstancedBufferAttribute(
      new Float32Array(people.flatMap((person) => [...read(person)])),
      size,
    );
  const tint = (value: string) => new Color(value).toArray() as number[];
  geometry.setAttribute(
    "person",
    each(1, (person) => [person]),
  );
  geometry.setAttribute(
    "shirt",
    each(3, (person) => tint(kitOf(person).shirt)),
  );
  geometry.setAttribute(
    "shorts",
    each(3, (person) => tint(kitOf(person).shorts)),
  );
  geometry.setAttribute(
    "trim",
    each(3, (person) => tint(kitOf(person).trim)),
  );
  geometry.setAttribute(
    "skinTone",
    each(3, (person) => FACES[PEOPLE[person]!.face]!.tone),
  );
  geometry.setAttribute(
    "shirtNumber",
    each(1, (person) => [PEOPLE[person]!.shirt]),
  );
  return geometry;
}

/** A head's texture coordinates, moved into its cell of the atlas. */
function inCell(source: BufferGeometry, cell: number): BufferGeometry {
  const geometry = source.clone();
  const uv = source.getAttribute("uv");
  const moved = new Float32Array(uv.count * 2);
  for (let vertex = 0; vertex < uv.count; vertex += 1) {
    moved[vertex * 2] = (uv.getX(vertex) + (cell % 4)) / 4;
    moved[vertex * 2 + 1] = (uv.getY(vertex) + Math.floor(cell / 4)) / 2;
  }
  geometry.setAttribute("uv", new BufferAttribute(moved, 2));
  return geometry;
}

function personMesh(
  geometry: BufferGeometry,
  material: Material,
  depth: Material,
): Mesh {
  const mesh = new Mesh(geometry, material);
  // Positions come from the bone texture, so three.js cannot tell where the people are.
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.customDepthMaterial = depth;
  return mesh;
}

/** Turns what each person is doing into the bones of the rig. */
class Choreographer {
  readonly bones: DataTexture;
  private readonly rows: Float32Array;
  private readonly pose: Pose;
  private readonly gaits: Gait[];
  private readonly arms: Float32Array;
  private readonly neck: number;
  private readonly head: number;
  private readonly memory = PEOPLE.map((_, index) => ({
    cycle: (index * 0.37) % 1,
    gaze: 0,
  }));
  private clock = 0;

  constructor(private readonly assets: PlayerAssets) {
    const { rig, clips } = assets;
    const width = rig.names.length * 3;
    this.rows = new Float32Array(width * 4 * PEOPLE.length);
    this.bones = new DataTexture(
      this.rows,
      width,
      PEOPLE.length,
      RGBAFormat,
      FloatType,
    );
    this.bones.minFilter = NearestFilter;
    this.bones.magFilter = NearestFilter;
    this.pose = createPose(rig.names.length);
    this.gaits = [
      { clip: clips.idle, speed: 0 },
      { clip: clips.walk, speed: GAIT_SPEEDS.walk },
      { clip: clips.jog, speed: GAIT_SPEEDS.jog },
      { clip: clips.run, speed: GAIT_SPEEDS.run },
      { clip: clips.sprint, speed: GAIT_SPEEDS.sprint },
    ];
    this.arms = new Float32Array(
      rig.names.map((name) => (/Clavicle|Arm|Hand|Forearm/.test(name) ? 1 : 0)),
    );
    this.neck = rig.names.indexOf("Neck");
    this.head = rig.names.indexOf("Head");
  }

  update(match: Match): void {
    const dt = Math.max(0, match.clock - this.clock);
    this.clock = match.clock;
    match.people.forEach((mover, index) => this.place(match, mover, index, dt));
    this.bones.needsUpdate = true;
  }

  private place(match: Match, mover: Mover, index: number, dt: number): void {
    const { rig, clips } = this.assets;
    const memory = this.memory[index]!;
    const offset = index * 1.37;

    // Running: the two nearest gaits, in step with each other and with the ground covered.
    const { slow, fast, mix } = gaitsAt(this.gaits, mover.speed);
    const stride =
      (slow.clip.stride || fast.clip.stride) * (1 - mix) +
      fast.clip.stride * mix;
    if (stride > 0)
      memory.cycle = (memory.cycle + (mover.speed / stride) * dt) % 1;
    const time = (gait: Gait) =>
      gait.clip.stride > 0
        ? (((memory.cycle + gait.clip.leftForward) % 1) *
            (gait.clip.frames - 1)) /
          gait.clip.fps
        : match.clock * (0.85 + (index % 5) * 0.07) + offset;
    const standing: Gait =
      slow.speed === 0 && index % 3 === 0
        ? { clip: clips.ready, speed: 0 }
        : slow;
    blendClip(this.pose, standing.clip, time(standing), 1);
    blendClip(this.pose, fast.clip, time(fast), mix);

    // Celebrating.
    // The clips are long; this keeps to the part of each with the arms in the air, back and forth.
    if (index % 3 === 0)
      blendClip(this.pose, clips.cheerC, match.clock + offset, mover.joy);
    else
      blendClip(
        this.pose,
        clips.cheerB,
        3.3 + Math.sin(match.clock * 1.9 + offset) * 0.7,
        mover.joy,
      );
    const jump =
      mover.joy * Math.max(0, Math.sin(match.clock * 6.2 + offset * 2)) * 0.24;
    blendClip(
      this.pose,
      clips.cheerB,
      3.3 + Math.sin(match.clock * 7) * 0.08,
      mover.armsOut * 0.92,
      this.arms,
    );

    // On the ball, or diving for it.
    if (mover.action) {
      const clip = clips[mover.action.clip as ClipName];
      const length = (clip.frames - 1) / clip.fps;
      // A beaten keeper stays down for a while.
      const end = mover.action.clip === "dive" ? length + 4 : length;
      const fadeOut = clamp(
        (end - mover.action.time) / (mover.action.clip === "dive" ? 1.1 : 0.28),
        0,
        1,
      );
      blendClip(
        this.pose,
        clip,
        mover.action.time,
        clamp(mover.action.time / 0.14, 0, 1) * fadeOut,
      );
    }

    // Watching the ball.
    const busy =
      mover.joy > 0.3 || mover.action?.clip === "dive" || sinceGoal(match) > 1;
    const towards = bearing(mover, match.ball) - mover.heading;
    const yaw = busy
      ? 0
      : clamp(Math.atan2(Math.sin(towards), Math.cos(towards)), -1.15, 1.15) *
        0.8;
    memory.gaze += (yaw - memory.gaze) * (1 - Math.exp(-6 * dt));

    const lean = clamp(-mover.turning * mover.speed * 0.022, -0.28, 0.28);
    writeBones(
      rig,
      this.pose,
      { x: mover.x, y: jump, z: mover.z, heading: mover.heading, lean },
      { yaw: memory.gaze, neck: this.neck, head: this.head },
      this.rows,
      index * rig.names.length * 12,
    );
  }
}

/** Both Teams and the referee: 23 people in nine draw calls. */
export function Players() {
  const assets = usePlayerAssets();
  const { match } = useWorld();

  const cast = useMemo(() => {
    const choreographer = new Choreographer(assets);
    const digits = digitsTexture();
    const body = bodyMaterial(choreographer.bones, {
      ...assets.textures,
      digits,
    });
    const head = headMaterial(choreographer.bones, assets.textures.heads);
    const depth = shadowMaterial(choreographer.bones);
    const everyone = PEOPLE.map((_, index) => index);
    const meshes = [personMesh(instanced(assets.body, everyone), body, depth)];
    FACES.forEach(({ head: model, cell }, face) => {
      const people = everyone.filter((index) => PEOPLE[index]!.face === face);
      if (people.length === 0) return;
      meshes.push(
        personMesh(
          instanced(inCell(assets.heads[model]!, cell), people),
          head,
          depth,
        ),
      );
    });
    const dispose = () => {
      for (const mesh of meshes) mesh.geometry.dispose();
      for (const resource of [choreographer.bones, digits, body, head, depth])
        resource.dispose();
    };
    return { choreographer, meshes, dispose };
  }, [assets]);
  useEffect(() => cast.dispose, [cast]);

  useFrame(() => cast.choreographer.update(match));

  return (
    <>
      {cast.meshes.map((mesh) => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
    </>
  );
}
