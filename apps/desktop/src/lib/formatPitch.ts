import type { Money } from "@footconnect/shared";
import { formatMoney } from "./formatMoney";

/** A Pitch's cheapest active Game Option as copy: "from 3,000 DZD", or "No Game Options". */
export function fromPriceLabel(fromPrice: Money | null | undefined): string {
  return fromPrice ? `from ${formatMoney(fromPrice)}` : "No Game Options";
}

/** A match format as a short label: FIVE_A_SIDE is "5v5". */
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

/** A Pitch surface as copy: ARTIFICIAL_TURF is "Astroturf". */
export function getSurfaceLabel(surface?: string | null): string {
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

/** A Game Option's label: "5v5 · 60 min". */
export function gameOptionLabel(format: string | null | undefined, durationMinutes?: number | null): string {
  const badge = getFormatBadge(format);
  return durationMinutes ? `${badge}, ${durationMinutes} min` : badge;
}

const GROUND: Record<string, string> = {
  NATURAL_GRASS: "natural grass",
  ARTIFICIAL_TURF: "artificial turf",
  INDOOR_PARQUET: "indoor parquet",
  CONCRETE: "concrete",
};

/** A Pitch's Formats and ground in one line, for a board lane: "5v5, 7v7, artificial turf". */
export function pitchLaneDetail(pitch: { supportedFormats?: readonly string[] | null; surface?: string | null }): string {
  const ground = pitch.surface ? (GROUND[pitch.surface] ?? pitch.surface.replace(/_/g, " ").toLowerCase()) : null;
  return [...(pitch.supportedFormats ?? []).map((f) => getFormatBadge(f)), ground].filter(Boolean).join(", ");
}
