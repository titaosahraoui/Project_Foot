import { colors, marketing } from "@footconnect/ui";
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from "three";
import { random } from "@/lib/stadiumRing";

/** Textures drawn in the browser: lettering, seats, nets and light. */
const DISPLAY = marketing.fontFamily.display;

export function canvas2d(width: number, height: number): CanvasRenderingContext2D {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("2D canvas is unavailable");
  return context;
}

function finish(context: CanvasRenderingContext2D): CanvasTexture {
  const texture = new CanvasTexture(context.canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** The display face has to be there before a canvas can draw with it. */
export function loadSceneFonts(): Promise<unknown> {
  return document.fonts.load(`800 64px ${DISPLAY}`, "0123456789FOOTCONNECT");
}

/** A soft round glow, white at the centre and transparent at the edge, for lamps and halos. */
export function glowTexture(): CanvasTexture {
  const size = 128;
  const context = canvas2d(size, size);
  const glow = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  glow.addColorStop(0, "rgba(255, 255, 255, 1)");
  glow.addColorStop(0.12, "rgba(255, 255, 255, 0.55)");
  glow.addColorStop(0.4, "rgba(255, 255, 255, 0.12)");
  glow.addColorStop(1, "rgba(255, 255, 255, 0)");
  context.fillStyle = glow;
  context.fillRect(0, 0, size, size);
  return finish(context);
}

/** The digits 0 to 9 in one row, white on black, for shirt numbers. */
export function digitsTexture(): CanvasTexture {
  const cell = 64;
  const context = canvas2d(cell * 10, 96);
  context.fillStyle = "#000";
  context.fillRect(0, 0, cell * 10, 96);
  context.fillStyle = "#fff";
  context.textAlign = "center";
  context.textBaseline = "alphabetic";
  context.font = `800 118px ${DISPLAY}`;
  for (let digit = 0; digit < 10; digit += 1) context.fillText(String(digit), cell * (digit + 0.5), 90, cell * 0.94);
  return finish(context);
}

/** Two rows' worth of seat backs, repeated along every row of the stands. */
export function seatTexture(): CanvasTexture {
  const context = canvas2d(64, 64);
  context.clearRect(0, 0, 64, 64);
  context.fillStyle = "#fff";
  context.beginPath();
  context.roundRect(6, 8, 52, 60, 12);
  context.fill();
  context.fillStyle = "rgba(0, 0, 0, 0.35)";
  context.fillRect(6, 44, 52, 20);
  const texture = finish(context);
  texture.wrapS = RepeatWrapping;
  return texture;
}

/** The perimeter boards: the wordmark and the mark, over and over. */
export function boardTexture(): CanvasTexture {
  const width = 1024;
  const height = 96;
  const context = canvas2d(width, height);
  context.fillStyle = "#050805";
  context.fillRect(0, 0, width, height);
  context.fillStyle = colors.brand;
  context.fillRect(width / 2, 0, width / 2, height);
  context.font = `800 84px ${DISPLAY}`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  for (const [index, ink] of [colors.brand, "#0a0f0a"].entries()) {
    const x = width * (0.25 + index * 0.5);
    context.fillStyle = ink;
    context.fillText("FOOTCONNECT", x + 38, height / 2 + 5, 372);
    drawMark(context, x - 196, height / 2, 32, ink);
  }
  const texture = finish(context);
  texture.wrapS = RepeatWrapping;
  return texture;
}

/** The logo's kick-off mark: a centre circle crossed by the halfway line. */
export function drawMark(context: CanvasRenderingContext2D, x: number, y: number, radius: number, ink: string): void {
  context.save();
  context.strokeStyle = ink;
  context.fillStyle = ink;
  context.lineWidth = radius * 0.24;
  context.beginPath();
  context.arc(x, y, radius * 0.72, 0, Math.PI * 2);
  context.stroke();
  context.beginPath();
  context.arc(x, y, radius * 0.24, 0, Math.PI * 2);
  context.fill();
  context.fillRect(x - radius * 0.12, y - radius * 1.12, radius * 0.24, radius * 0.4);
  context.fillRect(x - radius * 0.12, y + radius * 0.72, radius * 0.24, radius * 0.4);
  context.restore();
}

/** One square of goal net, as transparency. */
export function netTexture(): CanvasTexture {
  const context = canvas2d(64, 64);
  context.clearRect(0, 0, 64, 64);
  context.strokeStyle = "#fff";
  context.lineWidth = 7;
  context.strokeRect(0, 0, 64, 64);
  const texture = finish(context);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  return texture;
}

/**
 * Grass from close up, tiled over the Pitch: short strokes of light and dark. Red is a fine layer and
 * green a coarse one, which the turf shader mixes.
 */
export function grassTexture(): CanvasTexture {
  const size = 512;
  const context = canvas2d(size, size);
  const next = random(11);
  context.fillStyle = "rgb(128, 128, 128)";
  context.fillRect(0, 0, size, size);
  for (let stroke = 0; stroke < 16000; stroke += 1) {
    const x = next() * size;
    const y = next() * size;
    const length = 5 + next() * 13;
    const angle = next() * Math.PI * 2;
    const tone = Math.round(60 + next() * 150);
    context.strokeStyle = `rgba(${tone}, ${tone}, ${tone}, 0.5)`;
    context.lineWidth = 1 + next() * 1.2;
    // Drawn on every side it crosses, so the tile has no edge.
    for (const dx of [-size, 0, size]) {
      for (const dy of [-size, 0, size]) {
        if (x + dx < -20 || x + dx > size + 20 || y + dy < -20 || y + dy > size + 20) continue;
        context.beginPath();
        context.moveTo(x + dx, y + dy);
        context.lineTo(x + dx + Math.cos(angle) * length, y + dy + Math.sin(angle) * length);
        context.stroke();
      }
    }
  }
  const texture = new CanvasTexture(context.canvas);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

/** One Slot in the timeline: its hour, and whether it is free, taken or the one picked. */
export function slotTexture(hour: string, state: "free" | "taken" | "picked"): CanvasTexture {
  const context = canvas2d(384, 192);
  const ink = { free: colors.paper, taken: colors.textMuted, picked: colors.textOnLime }[state];
  context.beginPath();
  context.roundRect(6, 6, 372, 180, 26);
  context.fillStyle = { free: "rgba(10, 15, 10, 0.62)", taken: "rgba(10, 15, 10, 0.62)", picked: colors.brand }[state];
  context.fill();
  context.lineWidth = 6;
  context.strokeStyle = { free: colors.paper, taken: "rgba(142, 147, 121, 0.6)", picked: colors.brand }[state];
  context.stroke();
  context.fillStyle = ink;
  context.globalAlpha = state === "taken" ? 0.75 : 1;
  context.font = `800 128px ${DISPLAY}`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(hour, 192, 104);
  if (state === "taken") context.fillRect(60, 94, 264, 8);
  return finish(context);
}
