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
