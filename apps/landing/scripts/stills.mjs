/**
 * Encodes screenshots of the live scene into the lightweight path's stills, each within a size budget.
 * Usage: node stills.mjs <folder with sharp installed> <screenshots> <public/scenes>
 * Reads `<scene>-wide.png` (1920x1080) and `<scene>-tall.png` (720x1280) for every scene.
 */
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";

const [sharpDir, from, to] = process.argv.slice(2);
if (!sharpDir || !from || !to)
  throw new Error(
    "Usage: node stills.mjs <sharp folder> <screenshots> <public/scenes>",
  );
const sharp = createRequire(join(resolve(sharpDir), "package.json"))("sharp");

const SCENES = ["stadium", "kickoff", "opponents", "booking", "verify", "elo"];
const KB = 1000;

async function encode(image, budget, name) {
  for (let quality = 66; ; quality -= 4) {
    const bytes = await image
      .clone()
      .webp({ quality, effort: 6, smartSubsample: true })
      .toBuffer();
    if (bytes.length > budget && quality > 26) continue;
    writeFileSync(join(to, name), bytes);
    return `${name}: quality ${quality}, ${Math.round(bytes.length / KB)} kB`;
  }
}

const lines = await Promise.all(
  SCENES.flatMap((scene) => {
    const wide = join(from, `${scene}-wide.png`);
    return [
      encode(sharp(wide), 200 * KB, `${scene}-1920.webp`),
      encode(sharp(wide).resize(960), 72 * KB, `${scene}-960.webp`),
      encode(
        sharp(join(from, `${scene}-tall.png`)),
        78 * KB,
        `${scene}-portrait-720.webp`,
      ),
    ];
  }),
);
console.log(lines.join("\n"));
