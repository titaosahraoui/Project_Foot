/**
 * PROTOTYPE (map #250, ticket #252 "The six Division badges, tried on your iPhone").
 * Throwaway: lives only on the prototype/division-badges branch. Never merge.
 *
 * Three directions for the six Division badges, each as an SVG string:
 *   A Stitched ball  the shape completes: one more football panel per Division
 *   B Winged gem     the emblem grows: wings, crown, gem cut
 *   C Sleeve patch   the symbol changes: cone, ball, goal, cup, crown, diamond
 * `small` is the simplified drawing for a badge beside a word.
 */
export type Direction = "A" | "B" | "C";
export type Level = 1 | 2 | 3 | 4 | 5 | 6;

export const DIRECTIONS: { key: Direction; name: string; idea: string }[] = [
  { key: "A", name: "Stitched ball", idea: "One more panel per Division. Diamond is the whole ball." },
  { key: "B", name: "Winged gem", idea: "The emblem grows: wings, then a crown, then a cut gem." },
  { key: "C", name: "Sleeve patch", idea: "An embroidered patch. The symbol changes each time." },
];

type Ramp = { hi: string; light: string; mid: string; dark: string; deep: string };
export const METAL: Record<Level, Ramp> = {
  1: { hi: "#b9c2ca", light: "#86919c", mid: "#5f6a75", dark: "#3d464f", deep: "#22282e" },
  2: { hi: "#ffd6b3", light: "#e2965b", mid: "#b56737", dark: "#7b3f1f", deep: "#43200f" },
  3: { hi: "#ffffff", light: "#e3eaf0", mid: "#b0bcc7", dark: "#76838f", deep: "#3f4953" },
  4: { hi: "#fff4c9", light: "#ffd45c", mid: "#e6a520", dark: "#a26a0c", deep: "#543504" },
  5: { hi: "#efffff", light: "#a5eef0", mid: "#4fc0c8", dark: "#217c85", deep: "#0d4047" },
  6: { hi: "#ffffff", light: "#d3dbff", mid: "#93a2ff", dark: "#5459dc", deep: "#29256f" },
};

type P = [number, number];
const rad = (d: number) => (d * Math.PI) / 180;
const polar = (r: number, deg: number, cx = 50, cy = 50): P => [cx + r * Math.cos(rad(deg)), cy + r * Math.sin(rad(deg))];
const pts = (ps: P[]) => ps.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
const poly = (ps: P[], attrs: string) => `<polygon points="${pts(ps)}" ${attrs}/>`;
const lin = (id: string, stops: [number, string][], v = 'x1="0" y1="0" x2="0" y2="1"') =>
  `<linearGradient id="${id}" ${v}>${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join("")}</linearGradient>`;
const mirror = (ps: P[]): P[] => ps.map(([x, y]) => [100 - x, y]);
const wrap = (body: string, box = "0 0 100 100") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}">${body}</svg>`;

/** Shade a facet by which way it faces: light comes from the upper left. */
function facet(m: Ramp, deg: number): string {
  const lit = Math.cos(rad(deg - 235));
  return lit > 0.75 ? m.hi : lit > 0.25 ? m.light : lit > -0.35 ? m.mid : m.dark;
}

// ---------------------------------------------------------------- A: Stitched ball

/** PROTOTYPE (#253): which pieces of the Stitched ball to draw, so the Promotion can move them. */
export type BallParts = { panels?: number[]; core?: boolean | "empty"; base?: boolean };

export function ball(level: Level, id: string, small: boolean, parts: BallParts = {}): string {
  const m = METAL[level];
  const filled = level - 1;
  const base = parts.base ?? true;
  const coreMode = parts.core ?? true;
  const inner = small ? 20 : 18.5;
  const gap = small ? 4.2 : 2.6;
  let out = `<defs>${lin(`${id}c`, [[0, m.light], [0.5, m.mid], [1, m.dark]])}</defs>`;
  if (!small && base) out += `<circle cx="50" cy="50" r="48.5" fill="#0c110d" stroke="${m.dark}" stroke-width="1.4"/>`;
  for (let i = 0; i < 5; i += 1) {
    const mid = -54 + i * 72;
    const [a, b] = [mid - 36, mid + 36];
    const push = (p: P): P => [p[0] + gap * Math.cos(rad(mid)), p[1] + gap * Math.sin(rad(mid))];
    const p0 = push(polar(inner, a));
    const p1 = push(polar(inner, b));
    const o0 = push(polar(small ? 40 : 39, a + 5));
    const o1 = push(polar(small ? 40 : 39, b - 5));
    const tip = polar(small ? 50 : 46, mid);
    const lit = parts.panels ? parts.panels.includes(i) : i < filled;
    if (!lit) {
      if (!base) continue;
      out += poly([p0, o0, tip, o1, p1], small
        ? `fill="#ffffff" fill-opacity="0.17"`
        : `fill="#1a211c" stroke="#ffffff" stroke-opacity="0.2" stroke-width="0.9" stroke-dasharray="2.4 2"`);
      continue;
    }
    if (small) {
      out += poly([p0, o0, tip, o1, p1], `fill="${m.light}"`);
      continue;
    }
    // A raised panel: four facets around a smaller flat face.
    const c = polar(32, mid);
    const inset = (p: P): P => [p[0] + (c[0] - p[0]) * 0.26, p[1] + (c[1] - p[1]) * 0.26];
    const ring: P[] = [p0, o0, tip, o1, p1];
    ring.forEach((p, k) => {
      const q = ring[(k + 1) % ring.length]!;
      const deg = (Math.atan2((p[1] + q[1]) / 2 - c[1], (p[0] + q[0]) / 2 - c[0]) * 180) / Math.PI;
      out += poly([p, q, inset(q), inset(p)], `fill="${facet(m, deg)}"`);
    });
    out += poly(ring.map(inset), `fill="url(#${id}c)"`);
    out += poly(ring.map(inset), `fill="none" stroke="${m.hi}" stroke-opacity="0.55" stroke-width="0.8" stroke-dasharray="2.2 1.6"`);
  }
  const core = [0, 1, 2, 3, 4].map((k) => polar(inner, -90 + k * 72));
  if (small) return wrap(out + poly(core, `fill="${filled === 0 ? m.hi : m.hi}"`));
  if (coreMode === false) return wrap(out);
  if (coreMode === "empty") {
    return wrap(out + poly(core, `fill="#1a211c" stroke="#ffffff" stroke-opacity="0.28" stroke-width="0.9" stroke-dasharray="2.4 2"`));
  }
  core.forEach((p, k) => {
    const q = core[(k + 1) % 5]!;
    out += poly([p, q, [50, 50]], `fill="${facet(m, -54 + k * 72)}"`);
  });
  out += poly([0, 1, 2, 3, 4].map((k) => polar(inner * 0.66, -90 + k * 72)), `fill="${level === 6 ? m.hi : m.deep}"`);
  if (level === 6) {
    out += poly([[50, 41.5], [52, 48], [58.5, 50], [52, 52], [50, 58.5], [48, 52], [41.5, 50], [48, 48]], `fill="${m.dark}"`);
  }
  return wrap(out);
}

// ---------------------------------------------------------------- B: Winged gem

/** Feathers from the bottom up: the angle they point, how far they reach, how wide they are. */
const BLADES: Record<Level, [number, number, number][]> = {
  1: [],
  2: [[172, 40, 15]],
  3: [[164, 39, 12], [194, 46, 13]],
  4: [[155, 35, 9.5], [179, 43, 11], [204, 49, 12]],
  5: [[150, 32, 7.5], [171, 40, 8.5], [192, 46, 9], [214, 49, 10]],
  6: [[146, 33, 7.5], [165, 41, 8], [184, 47, 8.5], [203, 51, 9], [223, 53, 10]],
};

function gem(level: Level, id: string, small: boolean): string {
  const m = METAL[level];
  const cy = level >= 5 ? 58 : level === 4 ? 55 : level === 1 ? 50 : 52;
  const r = level === 1 ? 33 : level === 2 ? 28 : level === 3 ? 25 : 22;
  let out = `<defs>${lin(`${id}w`, [[0, m.hi], [0.5, m.light], [1, m.mid]])}${lin(`${id}g`, [[0, m.light], [1, m.dark]], 'x1="0" y1="0" x2="1" y2="1"')}</defs>`;

  const blades = small ? BLADES[level].filter((_, i, all) => all.length < 4 || i % 2 === (all.length - 1) % 2) : BLADES[level];
  for (const [deg, reach, wide] of blades) {
    const w = small ? wide * 1.45 : wide;
    const root = polar(r * 0.72, deg, 50, cy);
    const n: P = [-Math.sin(rad(deg)), Math.cos(rad(deg))];
    const at = (t: number, off: number): P => {
      const p = polar(t, deg, 50, cy);
      return [p[0] + n[0] * off, p[1] + n[1] * off];
    };
    const tip = at(reach, w * 0.55);
    const top: P[] = [root, at(r * 0.9, w * 0.5), at(reach * 0.78, w * 0.62), tip];
    const low: P[] = [root, at(r * 0.9, -w * 0.5), at(reach * 0.72, -w * 0.42), tip];
    for (const side of [(ps: P[]) => ps, mirror]) {
      if (small) {
        out += poly(side([...top, ...low.slice(1, 3).reverse()]), `fill="${m.light}"`);
      } else {
        out += poly(side(top), `fill="${m.mid}"`);
        out += poly(side(low), `fill="${m.light}"`);
        out += poly(side([...top, ...low.slice(1, 3).reverse()]), `fill="none" stroke="#0a0f0a" stroke-width="0.9" stroke-linejoin="round"`);
      }
    }
  }

  if (level >= 5) {
    // The crown: three points, five for Diamond.
    const y = cy - r - (small ? 1 : 0);
    const peaks: P[] = level === 6
      ? [[30, y - 6], [35, y - 1], [39, y - 17], [44, y - 7], [50, y - 28], [56, y - 7], [61, y - 17], [65, y - 1], [70, y - 6]]
      : [[35, y - 10], [42, y - 3], [50, y - 20], [58, y - 3], [65, y - 10]];
    const base: P[] = [[62, y + 8], [50, y + 3], [38, y + 8]];
    out += poly([...peaks, ...base], small ? `fill="${m.hi}"` : `fill="url(#${id}w)" stroke="#0a0f0a" stroke-width="0.9" stroke-linejoin="round"`);
  }
  if (level >= 4 && !small) {
    out += poly([[50, cy + r - 4], [56, cy + r + 1], [50, cy + r + 15], [44, cy + r + 1]], `fill="${m.mid}" stroke="#0a0f0a" stroke-width="0.9"`);
    out += poly([[50, cy + r - 4], [50, cy + r + 15], [44, cy + r + 1]], `fill="${m.light}"`);
  }

  const hex = (k: number) => [0, 1, 2, 3, 4, 5].map((i) => polar(r * k, -90 + i * 60, 50, cy));
  if (small) {
    out += poly(hex(1.18), `fill="#0a0f0a"`);
    out += poly(hex(1), `fill="${level === 1 ? m.light : m.hi}"`);
    out += poly(hex(0.5), `fill="${m.dark}"`);
    return wrap(out, { 1: "16 16 68 68", 2: "12 14 76 76", 3: "7 9 86 86", 4: "4 8 92 92", 5: "4 4 92 92", 6: "0 2 100 100" }[level]);
  }
  const outer = hex(1);
  const inner = hex(level >= 5 ? 0.58 : 0.74);
  out += poly(hex(1.07), `fill="#0a0f0a"`);
  outer.forEach((p, i) => {
    const j = (i + 1) % 6;
    out += poly([p, outer[j]!, inner[j]!, inner[i]!], `fill="${facet(m, -60 + i * 60)}"`);
  });
  if (level === 1) {
    out += poly(inner, `fill="${m.dark}"`);
    for (const p of hex(0.52)) out += `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="2.1" fill="${m.light}"/>`;
  } else if (level === 2) {
    out += poly(inner, `fill="url(#${id}g)"`);
    out += poly([[50, cy - 11], [61, cy], [61, cy + 7], [50, cy - 4], [39, cy + 7], [39, cy]], `fill="${m.hi}"`);
  } else if (level === 3) {
    out += poly(inner, `fill="url(#${id}g)"`);
    for (const d of [-6, 3]) out += poly([[50, cy - 5 + d], [59, cy + 4 + d], [59, cy + 9 + d], [50, cy + d], [41, cy + 9 + d], [41, cy + 4 + d]], `fill="${m.deep}"`);
  } else if (level === 4) {
    out += poly(inner, `fill="${m.dark}"`);
    out += poly(Array.from({ length: 10 }, (_, i) => polar(i % 2 ? 5.2 : 12.5, -90 + i * 36, 50, cy + 0.5)), `fill="${m.hi}"`);
  } else {
    // A cut stone: facets to the centre table.
    inner.forEach((p, i) => {
      const j = (i + 1) % 6;
      out += poly([p, inner[j]!, [50, cy]], `fill="${facet(m, -60 + i * 60 + (level === 6 ? 160 : 180))}"`);
    });
    const table = hex(0.3);
    out += poly(table, `fill="${m.hi}" fill-opacity="0.9"`);
  }
  if (level === 6) {
    const s = (x: number, y: number, k: number) => poly([[x, y - k], [x + k * 0.22, y - k * 0.22], [x + k, y], [x + k * 0.22, y + k * 0.22], [x, y + k], [x - k * 0.22, y + k * 0.22], [x - k, y], [x - k * 0.22, y - k * 0.22]], `fill="#ffffff"`);
    out += s(39, cy - 13, 6.5) + s(62, cy + 11, 4);
  }
  return wrap(out);
}

// ---------------------------------------------------------------- C: Sleeve patch

/** The six symbols, drawn in one colour (`f`) with cut-outs in another (`k`). */
function symbol(level: Level, f: string, k: string, light: string): string {
  switch (level) {
    case 1:
      return `<path d="M45 24 H55 L69 66 H31 Z" fill="${f}"/><path d="M41.7 34 H58.3 L61.3 43 H38.7 Z M35.7 52 H64.3 L67 60 H33 Z" fill="${k}"/><rect x="23" y="67" width="54" height="9" rx="3" fill="${f}"/>`;
    case 2: {
      const p = [0, 1, 2, 3, 4].map((i) => polar(10.5, -90 + i * 72));
      const seams = p.map((q, i) => { const e = polar(20, -90 + i * 72); return `M${q[0].toFixed(1)} ${q[1].toFixed(1)} L${e[0].toFixed(1)} ${e[1].toFixed(1)}`; }).join(" ");
      const caps = [0, 1, 2, 3, 4].map((i) => poly([polar(19, -90 + i * 72), polar(27, -90 + i * 72 - 21), polar(27, -90 + i * 72 + 21)], `fill="${k}"`)).join("");
      return `<circle cx="50" cy="50" r="27" fill="${f}"/>${poly(p, `fill="${k}"`)}<path d="${seams}" stroke="${k}" stroke-width="2.8" fill="none"/>${caps}`;
    }
    case 3:
      return `<path d="M33 38 V68 M41.5 38 V68 M50 38 V68 M58.5 38 V68 M67 38 V68 M27 46 H73 M27 54.5 H73 M27 63 H73" stroke="${light}" stroke-opacity="0.65" stroke-width="1.8" fill="none"/><path d="M24.5 72 V32.5 H75.5 V72" stroke="${f}" stroke-width="7.5" stroke-linejoin="round" stroke-linecap="round" fill="none"/>`;
    case 4:
      return `<path d="M34 30 H26 C25 43 30 49 38 50 M66 30 H74 C75 43 70 49 62 50" stroke="${f}" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M33 23 H67 V38 C67 51 60 57 50 58.5 C40 57 33 51 33 38 Z" fill="${f}"/><path d="M46 57 H54 L56 68 H44 Z" fill="${f}"/><rect x="35" y="67" width="30" height="9.5" rx="2.5" fill="${f}"/><path d="M40 29 V40 C40 45 42 48 45 50" stroke="${light}" stroke-width="3" stroke-linecap="round" fill="none"/>`;
    case 5:
      return `<path d="M23 37 L37 49 L50 26 L63 49 L77 37 L71 64 H29 Z" fill="${f}" stroke="${f}" stroke-width="2.5" stroke-linejoin="round"/><rect x="28" y="67" width="44" height="8" rx="2.5" fill="${f}"/><circle cx="23" cy="35" r="4.2" fill="${f}"/><circle cx="50" cy="24" r="4.6" fill="${f}"/><circle cx="77" cy="35" r="4.2" fill="${f}"/><circle cx="50" cy="56" r="4" fill="${k}"/><circle cx="38.5" cy="57.5" r="2.8" fill="${k}"/><circle cx="61.5" cy="57.5" r="2.8" fill="${k}"/>`;
    case 6:
      return `<path d="M34 29 H66 L79 45 L50 77 L21 45 Z" fill="${f}" stroke="${f}" stroke-width="2" stroke-linejoin="round"/><path d="M21 45 H79 M34 29 L40 45 L50 77 M66 29 L60 45 L50 77 M40 45 L50 29 L60 45" stroke="${k}" stroke-width="2.4" stroke-linejoin="round" fill="none"/>`;
  }
}

function patch(level: Level, id: string, small: boolean): string {
  const m = METAL[level];
  if (small) {
    return wrap(symbol(level, m.light, "#0a0f0a", m.hi), "18 18 64 64");
  }
  const twill = Array.from({ length: 25 }, (_, i) => `M${i * 8 - 60} 100 L${i * 8 + 40} 0`).join(" ");
  const satin = Array.from({ length: 34 }, (_, i) => `M0 ${i * 3} H100`).join(" ");
  const stars = level >= 4
    ? Array.from({ length: level - 3 }, (_, i) => {
        const x = 50 + (i - (level - 4) / 2) * 12;
        return poly(Array.from({ length: 10 }, (_, k) => polar(k % 2 ? 2.1 : 5, -90 + k * 36, x, 22.5)), `fill="${m.hi}"`);
      }).join("")
    : "";
  const drop = stars ? 6 : 0;
  const size = stars ? 0.76 : 0.88;
  return wrap(
    `<defs><clipPath id="${id}in"><circle cx="50" cy="50" r="40"/></clipPath>${lin(`${id}r`, [[0, m.light], [0.5, m.mid], [1, m.dark]])}${lin(`${id}f`, [[0, m.deep], [1, "#0d120e"]])}</defs>` +
      `<circle cx="50" cy="50" r="49" fill="${m.deep}"/>` +
      `<circle cx="50" cy="50" r="44.5" fill="none" stroke="url(#${id}r)" stroke-width="8"/>` +
      `<circle cx="50" cy="50" r="44.5" fill="none" stroke="${m.deep}" stroke-opacity="0.55" stroke-width="8" stroke-dasharray="0.7 1.63"/>` +
      `<circle cx="50" cy="50" r="40" fill="url(#${id}f)"/>` +
      `<g clip-path="url(#${id}in)"><path d="${twill}" stroke="#ffffff" stroke-opacity="0.07" stroke-width="2.4"/></g>` +
      `<circle cx="50" cy="50" r="37" fill="none" stroke="${m.light}" stroke-opacity="0.75" stroke-width="1" stroke-dasharray="3 2"/>` +
      stars +
      `<g transform="translate(${50 - 50 * size} ${50 - 50 * size + drop}) scale(${size})">` +
      `<g transform="translate(0 2)" opacity="0.7">${symbol(level, "#050805", "#050805", "#050805")}</g>` +
      symbol(level, m.light, m.deep, m.hi) +
      `</g>` +
      `<g clip-path="url(#${id}in)"><path d="${satin}" stroke="#000000" stroke-opacity="0.11" stroke-width="1"/></g>`,
  );
}

export function badgeSvg(direction: Direction, level: Level, id: string, small: boolean): string {
  return direction === "A" ? ball(level, id, small) : direction === "B" ? gem(level, id, small) : patch(level, id, small);
}
