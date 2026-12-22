import { describe, expect, it, vi } from "vitest";
import {
  nextPixelRatio,
  sceneMode,
  sceneOverride,
  sceneQuality,
  skipsPreloaderHold,
  type DeviceSignals,
} from "./deviceCapability";

/** A desktop-class device: WebGL 2, 8 cores, 8 GB, no data saver, motion allowed. */
const capable: DeviceSignals = {
  webgl: () => true,
  reducedMotion: false,
  saveData: false,
  cpuCores: 8,
  memoryGb: 8,
};

describe("sceneMode", () => {
  it("gives a capable device the live 3D Pitch", () => {
    expect(sceneMode(capable)).toBe("full");
  });

  it("falls back to the lightweight path when WebGL is missing", () => {
    expect(sceneMode({ ...capable, webgl: () => false })).toBe("light");
  });

  it("falls back when the visitor prefers reduced motion", () => {
    expect(sceneMode({ ...capable, reducedMotion: true })).toBe("light");
  });

  it("falls back when the visitor has data saver on", () => {
    expect(sceneMode({ ...capable, saveData: true })).toBe("light");
  });

  it("treats 4 cores or fewer as a low-power device", () => {
    expect(sceneMode({ ...capable, cpuCores: 4 })).toBe("light");
    expect(sceneMode({ ...capable, cpuCores: 2 })).toBe("light");
    expect(sceneMode({ ...capable, cpuCores: 6 })).toBe("full");
  });

  // Chromium rounds memory down to a power of two, so a 6 GB mid-range Android phone reports 4.
  it("treats 4 GB of memory or less as a low-power device", () => {
    expect(sceneMode({ ...capable, memoryGb: 4 })).toBe("light");
    expect(sceneMode({ ...capable, memoryGb: 2 })).toBe("light");
    expect(sceneMode({ ...capable, memoryGb: 8 })).toBe("full");
  });

  it("does not hold an unreported core count or memory size against the device", () => {
    // Safari reports neither memory nor, on some versions, cores.
    expect(sceneMode({ ...capable, cpuCores: undefined, memoryGb: undefined })).toBe("full");
  });

  it("asks about WebGL only when nothing else has ruled the 3D Pitch out", () => {
    const webgl = vi.fn(() => true);
    sceneMode({ ...capable, webgl, reducedMotion: true });
    sceneMode({ ...capable, webgl, memoryGb: 2 });
    sceneMode({ ...capable, webgl }, "light");
    expect(webgl).not.toHaveBeenCalled();

    sceneMode({ ...capable, webgl });
    expect(webgl).toHaveBeenCalledTimes(1);
  });

  it("lets `?scene=light` force the lightweight path on a capable device", () => {
    expect(sceneMode(capable, "light")).toBe("light");
  });

  it("lets `?scene=full` force the 3D Pitch on a low-power device", () => {
    expect(sceneMode({ ...capable, cpuCores: 2, memoryGb: 2, saveData: true }, "full")).toBe(
      "full",
    );
  });

  it("never forces the 3D Pitch without WebGL or against reduced motion", () => {
    expect(sceneMode({ ...capable, webgl: () => false }, "full")).toBe("light");
    expect(sceneMode({ ...capable, reducedMotion: true }, "full")).toBe("light");
  });
});

describe("sceneOverride", () => {
  it("reads the scene mode from the query string", () => {
    expect(sceneOverride("?scene=light")).toBe("light");
    expect(sceneOverride("?utm_source=x&scene=full")).toBe("full");
  });

  it("ignores a missing or unknown value", () => {
    expect(sceneOverride("")).toBeNull();
    expect(sceneOverride("?scene=cinema")).toBeNull();
  });
});

describe("skipsPreloaderHold", () => {
  it("keeps the full preloader on a capable device", () => {
    expect(skipsPreloaderHold(capable)).toBe(false);
  });

  it("lifts the preloader early on a low-power device, which is slow enough already", () => {
    expect(skipsPreloaderHold({ ...capable, cpuCores: 4 })).toBe(true);
    expect(skipsPreloaderHold({ ...capable, saveData: true })).toBe(true);
  });

  it("follows the `?scene=` override in both directions", () => {
    expect(skipsPreloaderHold(capable, "light")).toBe(true);
    expect(skipsPreloaderHold({ ...capable, cpuCores: 2 }, "full")).toBe(false);
  });
});

describe("sceneQuality", () => {
  it("fills the stands on a desktop-class device", () => {
    expect(sceneQuality(8, 1440).crowd).toBeGreaterThan(sceneQuality(6, 1440).crowd);
    expect(sceneQuality(undefined, 1440)).toEqual(sceneQuality(12, 1440));
  });

  it("draws less on a phone, however many cores it reports", () => {
    expect(sceneQuality(8, 390)).toEqual(sceneQuality(6, 1440));
  });
});

describe("nextPixelRatio", () => {
  it("gives up resolution when frames are slow, down to a floor", () => {
    expect(nextPixelRatio(1.75, 1 / 30, 1.75)).toBe(1.5);
    expect(nextPixelRatio(0.75, 1 / 15, 1.75)).toBe(0.75);
  });

  it("takes it back when frames are fast, up to the cap", () => {
    expect(nextPixelRatio(1.5, 1 / 60, 1.75)).toBe(1.75);
    expect(nextPixelRatio(1.75, 1 / 120, 1.75)).toBe(1.75);
  });

  it("stays put in between, so it does not flicker between two sizes", () => {
    expect(nextPixelRatio(1.25, 1 / 50, 1.75)).toBe(1.25);
  });
});
