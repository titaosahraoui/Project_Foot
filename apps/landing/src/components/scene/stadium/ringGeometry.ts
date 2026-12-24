import { BufferGeometry, Color, Float32BufferAttribute } from "three";
import { ringLength, ringPoint } from "@/lib/stadiumRing";

/** A corner of a cross-section: metres out from the touchline, height, and how lit it is (0 to 1). */
export type Corner = { offset: number; y: number; shade: number };

const SEGMENTS = 132;

/**
 * Sweeps a cross-section round the whole stadium. Consecutive corners make one strip each, flat
 * shaded; `u` runs along the ring in metres and `v` from one corner to the next. Reading the corners
 * outwards and upwards, strips face the Pitch and the sky.
 */
export function sweep(
  strips: readonly (readonly [from: Corner, to: Corner])[],
  color: string,
): BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const shades: number[] = [];
  const indices: number[] = [];
  const base = new Color(color);

  for (const [from, to] of strips) {
    const run = to.offset - from.offset;
    const rise = to.y - from.y;
    const length = Math.hypot(run, rise);
    const out = -rise / length;
    const up = run / length;
    const first = positions.length / 3;
    const metres = ringLength(from.offset);
    for (let segment = 0; segment <= SEGMENTS; segment += 1) {
      const share = segment / SEGMENTS;
      // Every ring starts on the same straight, so matching shares of two rings are not quite in
      // line in the corners: take the direction from one and push it out for the other.
      const inner = ringPoint(share, from.offset);
      for (const corner of [from, to]) {
        const push = corner.offset - from.offset;
        positions.push(
          inner.x + inner.nx * push,
          corner.y,
          inner.z + inner.nz * push,
        );
        normals.push(inner.nx * out, up, inner.nz * out);
        uvs.push(share * metres, corner === from ? 0 : 1);
        shades.push(
          base.r * corner.shade,
          base.g * corner.shade,
          base.b * corner.shade,
        );
      }
      if (segment === SEGMENTS) continue;
      const a = first + segment * 2;
      indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setAttribute("color", new Float32BufferAttribute(shades, 3));
  geometry.setIndex(indices);
  return geometry;
}
