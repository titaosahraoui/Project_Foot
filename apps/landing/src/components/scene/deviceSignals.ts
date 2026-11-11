import type { DeviceSignals } from "@/lib/deviceCapability";

/** Network and memory hints that only some browsers expose. */
type HintedNavigator = Navigator & {
  deviceMemory?: number;
  connection?: { saveData?: boolean };
};

let webglSupport: boolean | undefined;

/**
 * Whether this browser can create the WebGL 2 context three.js needs. Creating a context is slow on
 * a weak device, so the answer is cached and callers ask only when nothing else rules 3D out.
 */
function supportsWebgl(): boolean {
  if (webglSupport === undefined) {
    try {
      // A software renderer counts as no WebGL: it would draw the scene at a few frames a second.
      const context = document
        .createElement("canvas")
        .getContext("webgl2", { failIfMajorPerformanceCaveat: true });
      // Browsers cap the number of live contexts: hand this one back straight away.
      context?.getExtension("WEBGL_lose_context")?.loseContext();
      webglSupport = context !== null;
    } catch {
      webglSupport = false;
    }
  }
  return webglSupport;
}

/**
 * What the browser reports about the device. Cheap to read: WebGL is probed only if `sceneMode` asks.
 * The reduced-motion preference comes from the motion layer.
 */
export function readDeviceHints(): Omit<DeviceSignals, "reducedMotion"> {
  const hinted: HintedNavigator = navigator;
  return {
    webgl: supportsWebgl,
    saveData: hinted.connection?.saveData === true,
    cpuCores: navigator.hardwareConcurrency || undefined,
    memoryGb: hinted.deviceMemory,
  };
}
