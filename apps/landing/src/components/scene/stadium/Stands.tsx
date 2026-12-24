import { marketing } from "@footconnect/ui";
import { useEffect, useMemo } from "react";
import {
  BoxGeometry,
  Color,
  DoubleSide,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
  type BufferGeometry,
} from "three";
import {
  ringLength,
  ringPoint,
  SEAT,
  TIERS,
  type Tier,
} from "@/lib/stadiumRing";
import { seatTexture } from "../textures";
import { sweep, type Corner } from "./ringGeometry";

const { stadium } = marketing.scene;

/** Where the roof's inner edge hangs, and the lamps with it. */
export const ROOF = {
  inner: 15,
  outer: 47,
  edgeHeight: 31.5,
  backHeight: 34.5,
} as const;

const corner = (offset: number, y: number, shade: number): Corner => ({
  offset,
  y,
  shade,
});

/** The steps of one tier, darker in the corner of each step and towards the back. */
function steps(tier: Tier): [Corner, Corner][] {
  const strips: [Corner, Corner][] = [];
  for (let row = 0; row < tier.rows; row += 1) {
    const back = 1 - (row / tier.rows) * 0.45;
    const offset = tier.offset + row * tier.depth;
    const y = tier.base + row * tier.rise;
    strips.push([
      corner(offset, y, 0.35 * back),
      corner(offset, y + tier.rise, 0.9 * back),
    ]);
    strips.push([
      corner(offset, y + tier.rise, 0.9 * back),
      corner(offset + tier.depth, y + tier.rise, 0.3 * back),
    ]);
  }
  return strips;
}

/** Concrete: both tiers, the walls in front of them, the concourse between and the back wall. */
function concrete(): BufferGeometry {
  const [lower, upper] = TIERS;
  const lowerBack = lower.offset + lower.rows * lower.depth;
  const lowerTop = lower.base + lower.rows * lower.rise;
  const upperBack = upper.offset + upper.rows * upper.depth;
  const upperTop = upper.base + upper.rows * upper.rise;
  return sweep(
    [
      [corner(lower.offset, 0, 0.5), corner(lower.offset, lower.base, 0.85)],
      ...steps(lower),
      [
        corner(lowerBack, lowerTop, 0.35),
        corner(lowerBack + 1.5, lowerTop, 0.2),
      ],
      [
        corner(lowerBack + 1.5, lowerTop, 0.16),
        corner(lowerBack + 1.5, upper.base, 0.08),
      ],
      [
        corner(upper.offset, upper.base - 2.1, 0.7),
        corner(upper.offset, upper.base + 0.9, 1),
      ],
      ...steps(upper),
      [
        corner(upperBack, upperTop, 0.4),
        corner(upperBack + 0.6, ROOF.backHeight, 0.12),
      ],
    ],
    stadium.concrete,
  );
}

/** The roof from below: panels between ribs, darker towards the back where the lamps do not reach. */
function ceiling(): [Corner, Corner][] {
  const panels = 9;
  const at = (share: number) => ({
    offset: ROOF.outer + (ROOF.inner - ROOF.outer) * share,
    y: ROOF.backHeight + (ROOF.edgeHeight - ROOF.backHeight) * share,
  });
  return Array.from({ length: panels }, (_, panel): [Corner, Corner][] => {
    const lit = 0.07 + 0.36 * ((panel + 1) / panels) ** 1.8;
    const seam = (panel + 0.93) / panels;
    return [
      [
        { ...at(panel / panels), shade: lit * 0.8 },
        { ...at(seam), shade: lit },
      ],
      [
        { ...at(seam), shade: lit * 0.35 },
        { ...at((panel + 1) / panels), shade: lit * 0.35 },
      ],
    ];
  }).flat();
}

/** The underside of the upper tier and of the roof, and the roof's front edge. */
function steelwork(): BufferGeometry {
  const [lower, upper] = TIERS;
  return sweep(
    [
      // Read inwards, so these strips face down.
      [
        corner(
          lower.offset + lower.rows * lower.depth + 1.5,
          upper.base - 0.4,
          0.06,
        ),
        corner(upper.offset, upper.base - 2.1, 0.24),
      ],
      ...ceiling(),
      [
        corner(ROOF.inner, ROOF.edgeHeight, 0.8),
        corner(ROOF.inner, ROOF.edgeHeight + 1.9, 0.5),
      ],
      [
        corner(ROOF.inner, ROOF.edgeHeight + 1.9, 0.18),
        corner(ROOF.outer, ROOF.backHeight + 2.2, 0.1),
      ],
    ],
    stadium.steel,
  );
}

/** A strip of seat backs behind every row, in blocks of the two seat colours. */
function seatBacks(): BufferGeometry {
  const strips = TIERS.flatMap((tier) =>
    Array.from({ length: tier.rows }, (_, row): [Corner, Corner] => {
      const offset = tier.offset + (row + 0.74) * tier.depth;
      const y = tier.base + (row + 1) * tier.rise;
      const shade = 1 - (row / tier.rows) * 0.5;
      return [
        corner(offset, y + 0.08, shade),
        corner(offset + 0.06, y + 0.8, shade),
      ];
    }),
  );
  const geometry = sweep(strips, "#ffffff");
  // Every fourth block is lime.
  const colors = geometry.getAttribute("color");
  const uv = geometry.getAttribute("uv");
  const main = new Color(stadium.seat);
  const accent = new Color(stadium.seatAccent);
  const block = (SEAT.block + SEAT.aisle) * SEAT.pitch;
  for (let index = 0; index < colors.count; index += 1) {
    const tint =
      Math.floor(uv.getX(index) / block / 1.5) % 5 === 2 ? accent : main;
    const shade = colors.getX(index);
    colors.setXYZ(index, tint.r * shade, tint.g * shade, tint.b * shade);
    uv.setX(index, uv.getX(index) / SEAT.pitch);
  }
  return geometry;
}

/** Trusses under the roof, one every seven metres or so, each a beam with a deeper chord below it. */
function trusses(): InstancedMesh {
  const count = Math.round(ringLength(ROOF.inner) / 7);
  const mesh = new InstancedMesh(
    new BoxGeometry(1, 1, 1),
    new MeshStandardMaterial({ color: stadium.steel, roughness: 0.6 }),
    count * 2,
  );
  const matrix = new Matrix4();
  const turn = new Quaternion();
  const along = new Vector3();
  const reach = ROOF.outer - ROOF.inner;
  const slope = Math.atan2(ROOF.backHeight - ROOF.edgeHeight, reach);
  for (let index = 0; index < count; index += 1) {
    const { x, z, nx, nz } = ringPoint(index / count, ROOF.inner);
    along.set(nx * Math.cos(slope), Math.sin(slope), nz * Math.cos(slope));
    turn.setFromUnitVectors(new Vector3(0, 0, 1), along);
    const middle = reach / 2;
    const place = (
      drop: number,
      thickness: number,
      length: number,
      start: number,
      slot: number,
    ) => {
      const from = start + length / 2;
      matrix.compose(
        new Vector3(
          x + along.x * from,
          ROOF.edgeHeight - drop + along.y * from,
          z + along.z * from,
        ),
        turn,
        new Vector3(thickness, thickness, length),
      );
      mesh.setMatrixAt(index * 2 + slot, matrix);
    };
    place(0.35, 0.34, reach, 0, 0);
    place(1.7, 0.2, middle * 1.4, 2, 1);
  }
  return mesh;
}

/** The empty stadium: two tiers of seats under a roof. */
export function Stands() {
  const built = useMemo(() => {
    const seats = seatTexture();
    const beams = trusses();
    return {
      seats,
      beams,
      concrete: concrete(),
      steel: steelwork(),
      backs: seatBacks(),
      solid: new MeshLambertMaterial({ vertexColors: true, side: DoubleSide }),
      seat: new MeshLambertMaterial({
        vertexColors: true,
        map: seats,
        alphaTest: 0.5,
        side: DoubleSide,
      }),
    };
  }, []);
  useEffect(
    () => () => {
      for (const resource of [
        built.seats,
        built.concrete,
        built.steel,
        built.backs,
        built.solid,
        built.seat,
      ])
        resource.dispose();
      built.beams.geometry.dispose();
      built.beams.dispose();
    },
    [built],
  );

  return (
    <>
      <mesh geometry={built.concrete} material={built.solid} />
      <mesh geometry={built.steel} material={built.solid} />
      <mesh geometry={built.backs} material={built.seat} />
      <primitive object={built.beams} />
    </>
  );
}
