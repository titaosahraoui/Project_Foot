/**
 * Decides whether a visitor gets the live 3D Pitch or the lightweight path (static scene images).
 * Pure: the browser is read once in `components/scene/deviceSignals.ts` and passed in here.
 */

/** What the browser reports about the device. `undefined` means the browser does not say. */
export type DeviceSignals = {
  /**
   * Whether a WebGL 2 context can be created. Asked last, and only when nothing else rules 3D out,
   * because creating a context to find out is slow on exactly the devices that will not use it.
   */
  webgl: () => boolean;
  /** The visitor prefers reduced motion. */
  reducedMotion: boolean;
  /** The visitor asked the browser to save data. */
  saveData: boolean;
  /** Logical processor cores (`navigator.hardwareConcurrency`). */
  cpuCores: number | undefined;
  /** Approximate memory in GB (`navigator.deviceMemory`, Chromium only, capped at 8). */
  memoryGb: number | undefined;
};

/** `full` is the live 3D Pitch; `light` is static scene images with simple fades. */
export type SceneMode = "full" | "light";

/** At or below either limit the device counts as low-power. Most mid-range Android phones do. */
const LOW_POWER_CORES = 4;
const LOW_POWER_MEMORY_GB = 4;

function isLowPower(signals: Pick<DeviceSignals, "saveData" | "cpuCores" | "memoryGb">): boolean {
  if (signals.saveData) return true;
  if (signals.cpuCores !== undefined && signals.cpuCores <= LOW_POWER_CORES) return true;
  return signals.memoryGb !== undefined && signals.memoryGb <= LOW_POWER_MEMORY_GB;
}

/**
 * The scene a visitor gets. `override` (from `?scene=`) skips the low-power guess in either
 * direction, for checking both paths on one machine. It never forces 3D without WebGL or against
 * the visitor's reduced-motion preference.
 */
export function sceneMode(signals: DeviceSignals, override: SceneMode | null = null): SceneMode {
  if (signals.reducedMotion || isLightweight(signals, override)) return "light";
  return signals.webgl() ? "full" : "light";
}

/** The device is low-power, or `?scene=` says to treat it as one or as a capable one. */
function isLightweight(
  signals: Omit<DeviceSignals, "reducedMotion" | "webgl">,
  override: SceneMode | null,
): boolean {
  return override === "light" || (override !== "full" && isLowPower(signals));
}

/**
 * Whether the preloader lifts as soon as the fonts are in, without its usual hold. A low-power
 * device is slow enough to reach the first screen already, and has no 3D scene to wait for.
 * It never asks about WebGL: the answer has to be cheap, because it is needed straight away.
 */
export function skipsPreloaderHold(
  signals: Omit<DeviceSignals, "reducedMotion" | "webgl">,
  override: SceneMode | null = null,
): boolean {
  return isLightweight(signals, override);
}

/** The `?scene=full | light` override in a URL's query string, if there is one. */
export function sceneOverride(search: string): SceneMode | null {
  const value = new URLSearchParams(search).get("scene");
  return value === "full" || value === "light" ? value : null;
}

/** How much of the stadium the live scene draws. */
export type SceneQuality = {
  /** People in the stands. */
  crowd: number;
  /** Whether the front rows get the more detailed bodies. */
  detailedCrowd: boolean;
  /** Side of the floodlights' shadow map, in pixels. */
  shadowMap: number;
  /** Cap on the canvas pixel ratio. */
  pixelRatio: number;
};

const QUALITY: Record<"high" | "medium", SceneQuality> = {
  high: { crowd: 22_000, detailedCrowd: true, shadowMap: 2048, pixelRatio: 1.75 },
  medium: { crowd: 13_000, detailedCrowd: false, shadowMap: 1024, pixelRatio: 1.25 },
};

/** Fewer cores than this, or a screen narrower than this in CSS pixels, gets the smaller crowd. */
const HIGH_QUALITY_CORES = 8;
const HIGH_QUALITY_WIDTH = 900;

/** The starting quality. The scene lowers its own resolution from here if frames come too slowly. */
export function sceneQuality(cpuCores: number | undefined, screenWidth: number): SceneQuality {
  const small = screenWidth < HIGH_QUALITY_WIDTH;
  const modest = cpuCores !== undefined && cpuCores < HIGH_QUALITY_CORES;
  return small || modest ? QUALITY.medium : QUALITY.high;
}

/** A frame slower than this, in seconds, is worth fewer pixels; faster than the other, more. */
const SLOW_FRAME = 1 / 45;
const FAST_FRAME = 1 / 58;
const RATIO_STEP = 0.25;
const MIN_RATIO = 0.75;

/** The pixel ratio to use next, given the average frame time at the `current` one. */
export function nextPixelRatio(current: number, averageFrame: number, max: number): number {
  if (averageFrame > SLOW_FRAME) return Math.max(MIN_RATIO, current - RATIO_STEP);
  if (averageFrame < FAST_FRAME) return Math.min(max, current + RATIO_STEP);
  return current;
}
