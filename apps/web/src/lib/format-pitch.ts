import type { PitchSurface } from "@footconnect/shared";

/**
 * Formats match formats (e.g. FIVE_A_SIDE -> 5v5)
 */
export function getFormatBadge(format?: string | null): string {
  switch (format) {
    case "FIVE_A_SIDE":
      return "5v5";
    case "SEVEN_A_SIDE":
      return "7v7";
    case "ELEVEN_A_SIDE":
      return "11v11";
    default:
      return format ?? "Match";
  }
}

/**
 * Formats pitch surface (e.g. ARTIFICIAL_TURF -> Astroturf)
 */
export function getSurfaceLabel(surface?: PitchSurface | string | null): string {
  switch (surface) {
    case "ARTIFICIAL_TURF":
      return "Astroturf";
    case "NATURAL_GRASS":
      return "Natural Grass";
    case "INDOOR_PARQUET":
      return "Indoor Parquet";
    case "CONCRETE":
      return "Concrete";
    default:
      return surface ? surface.replace(/_/g, " ") : "Pitch";
  }
}


