import { colors, marketing } from "@footconnect/ui";
import { CanvasTexture, SRGBColorSpace } from "three";
import { PITCH } from "./sceneLayout";

/** Pixels per metre of the painted Pitch. */
const SCALE = 32;

function canvas2d(width: number, height: number): CanvasRenderingContext2D {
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

/**
 * The Pitch seen from above: mown stripes, white markings and the pool of floodlight in the middle.
 * The scene has no real lights, so the lighting is painted in here.
 */
export function pitchTexture(): CanvasTexture {
  const width = PITCH.length * SCALE;
  const height = PITCH.width * SCALE;
  const context = canvas2d(width, height);
  const metres = (value: number) => value * SCALE;

  const stripes = 10;
  for (let stripe = 0; stripe < stripes; stripe += 1) {
    context.fillStyle = marketing.scene.turf[stripe % 2] ?? marketing.scene.turf[0];
    context.fillRect((stripe * width) / stripes, 0, width / stripes + 1, height);
  }

  // Floodlight: brightest in the middle, falling off into the corners.
  const light = context.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, width * 0.62);
  light.addColorStop(0, "rgba(255, 255, 255, 0.16)");
  light.addColorStop(0.55, "rgba(255, 255, 255, 0.03)");
  light.addColorStop(1, "rgba(0, 0, 0, 0.5)");
  context.fillStyle = light;
  context.fillRect(0, 0, width, height);

  context.strokeStyle = colors.paper;
  context.fillStyle = colors.paper;
  context.lineWidth = metres(0.12);
  const inset = metres(0.4);
  context.strokeRect(inset, inset, width - inset * 2, height - inset * 2);

  context.beginPath();
  context.moveTo(width / 2, inset);
  context.lineTo(width / 2, height - inset);
  context.stroke();

  context.beginPath();
  context.arc(width / 2, height / 2, metres(3), 0, Math.PI * 2);
  context.stroke();

  context.beginPath();
  context.arc(width / 2, height / 2, metres(0.2), 0, Math.PI * 2);
  context.fill();

  // Penalty areas: a 6 m half-circle at each end, as on a 5v5 Pitch.
  for (const side of [-1, 1]) {
    const goalLine = side < 0 ? inset : width - inset;
    context.beginPath();
    context.arc(goalLine, height / 2, metres(6), -Math.PI / 2, Math.PI / 2, side > 0);
    context.stroke();
    context.beginPath();
    context.arc(goalLine - side * metres(4.5), height / 2, metres(0.14), 0, Math.PI * 2);
    context.fill();
  }

  return finish(context);
}

/** A soft round glow, white at the centre and transparent at the edge, for lamps and halos. */
export function glowTexture(): CanvasTexture {
  const size = 128;
  const context = canvas2d(size, size);
  const glow = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  glow.addColorStop(0, "rgba(255, 255, 255, 1)");
  glow.addColorStop(0.25, "rgba(255, 255, 255, 0.45)");
  glow.addColorStop(1, "rgba(255, 255, 255, 0)");
  context.fillStyle = glow;
  context.fillRect(0, 0, size, size);
  return finish(context);
}
