import { describe, expect, it } from "vitest";
import {
  AMENITY_LABELS,
  AMENITY_OPTIONS,
  BUFFER_OPTIONS,
  checkGameOptionDraft,
  checkGameOptionPrice,
  checkNewPitch,
  checkPitchDetails,
  durationLabel,
  formatMapPosition,
  FORMAT_OPTIONS,
  LEAD_TIME_OPTIONS,
  nextGameOptionRow,
  parseMapPosition,
  parsePriceDzd,
  SURFACE_OPTIONS,
  type NewPitchForm,
  type PitchDetailsForm,
} from "./pitchForm";

const valid: NewPitchForm = {
  name: "Stade E2E",
  description: "",
  address: "Route de Ben Aknoun",
  city: "Algiers",
  mapPosition: "36.7576, 3.0122",
  surface: "ARTIFICIAL_TURF",
  amenities: [],
  bufferMinutes: 0,
  leadTimeMinutes: 120,
  gameOptions: [{ key: "1", format: "FIVE_A_SIDE", durationMinutes: 60, priceDzd: "3000" }],
};

describe("the New Pitch form", () => {
  it("reads the map position in the forms Google Maps copies", () => {
    for (const text of ["36.7538, 3.0588", "36.7538,3.0588", "  36.7538 ,  3.0588 ", "(36.7538, 3.0588)", "36.7538 3.0588"]) {
      expect(parseMapPosition(text)).toEqual({ lat: 36.7538, lng: 3.0588 });
    }
    for (const text of ["", "36.7538", "36,7538, 3,0588", "abc, def", "36.7538, 3.0588, 12"]) {
      expect(parseMapPosition(text)).toBeNull();
    }
  });

  it("explains an impossible position", () => {
    expect(checkNewPitch({ ...valid, mapPosition: "136.7, 3.05" })).toEqual({
      ok: false,
      problems: [
        {
          field: "new-pitch-map-position",
          message: "Latitude goes from -90 to 90 and longitude from -180 to 180. Check the order of the two numbers.",
        },
      ],
    });
  });

  it("reads a price in whole dinars", () => {
    expect(parsePriceDzd("8500")).toBe(8500);
    expect(parsePriceDzd(" 8 500 ")).toBe(8500);
    for (const text of ["", "8,500", "85.5", "-5", "abc"]) expect(parsePriceDzd(text)).toBeNull();
  });

  it("builds the createPitch body from a valid form", () => {
    expect(checkNewPitch(valid)).toEqual({
      ok: true,
      input: {
        name: "Stade E2E",
        description: undefined,
        address: "Route de Ben Aknoun",
        city: "Algiers",
        lat: 36.7576,
        lng: 3.0122,
        surface: "ARTIFICIAL_TURF",
        amenities: [],
        bufferMinutes: 0,
        leadTimeMinutes: 120,
        photos: [],
        gameOptions: [{ format: "FIVE_A_SIDE", durationMinutes: 60, price: { amountMinor: 300_000, currency: "DZD" } }],
      },
    });
  });

  it("trims what the owner typed", () => {
    const result = checkNewPitch({ ...valid, name: "  Stade El Biar ", description: "  ", address: " Route de Chéraga ", city: " Algiers " });
    expect(result).toMatchObject({ ok: true, input: { name: "Stade El Biar", description: undefined, address: "Route de Chéraga", city: "Algiers" } });
  });

  it("returns every problem, in field order", () => {
    expect(
      checkNewPitch({ ...valid, name: "S", mapPosition: "36.7576", gameOptions: [{ key: "1", format: "FIVE_A_SIDE", durationMinutes: 60, priceDzd: "" }] }),
    ).toEqual({
      ok: false,
      problems: [
        { field: "new-pitch-name", message: "Enter a name of at least 2 characters." },
        { field: "new-pitch-map-position", message: "Paste both numbers with a comma between them, like 36.7538, 3.0588." },
        { field: "option-price-1", message: "Game Option 1: enter a price above 0, in whole dinars." },
      ],
    });
  });

  it("names each length limit", () => {
    expect(
      checkNewPitch({ ...valid, name: "x".repeat(101), description: "x".repeat(1001), address: "Rue", city: "A" }),
    ).toEqual({
      ok: false,
      problems: [
        { field: "new-pitch-name", message: "Keep the name to 100 characters or fewer." },
        { field: "new-pitch-description", message: "Keep the description to 1,000 characters or fewer." },
        { field: "new-pitch-address", message: "Enter the street address, at least 5 characters." },
        { field: "new-pitch-city", message: "Enter the city." },
      ],
    });
    expect(checkNewPitch({ ...valid, address: "x".repeat(201), city: "x".repeat(101) })).toEqual({
      ok: false,
      problems: [
        { field: "new-pitch-address", message: "Keep the address to 200 characters or fewer." },
        { field: "new-pitch-city", message: "Keep the city to 100 characters or fewer." },
      ],
    });
  });

  it("refuses two Game Options with the same Format and length", () => {
    const rows = [
      { key: "1", format: "FIVE_A_SIDE", durationMinutes: 60, priceDzd: "3000" },
      { key: "2", format: "SEVEN_A_SIDE", durationMinutes: 90, priceDzd: "8000" },
      { key: "3", format: "FIVE_A_SIDE", durationMinutes: 60, priceDzd: "3500" },
    ] as const;
    expect(checkNewPitch({ ...valid, gameOptions: [...rows] })).toEqual({
      ok: false,
      problems: [{ field: "option-format-3", message: "Game Option 3 repeats Game Option 1. Change its Format or length." }],
    });
  });

  it("asks for a Game Option when none is left", () => {
    expect(checkNewPitch({ ...valid, gameOptions: [] })).toEqual({
      ok: false,
      problems: [{ field: "add-option", message: "Add at least one Game Option." }],
    });
  });

  it("suggests an unused Format and length for a new row", () => {
    expect(nextGameOptionRow([{ key: "1", format: "FIVE_A_SIDE", durationMinutes: 60, priceDzd: "3000" }], "2")).toEqual({
      key: "2",
      format: "FIVE_A_SIDE",
      durationMinutes: 90,
      priceDzd: "",
    });
  });
});

describe("the Details tab", () => {
  const details: PitchDetailsForm = {
    name: " Hydra Arena ",
    description: "  ",
    address: "Rue de Hydra 12",
    city: "Algiers",
    mapPosition: formatMapPosition(36.7538, 3.0588),
    surface: "NATURAL_GRASS",
    amenities: ["LIGHTING"],
    isActive: true,
  };

  it("writes a map position the way the form reads it", () => {
    expect(formatMapPosition(36.7538, 3.0588)).toBe("36.7538, 3.0588");
    expect(parseMapPosition(formatMapPosition(-33.9, 151.2))).toEqual({ lat: -33.9, lng: 151.2 });
  });

  it("sends an emptied description, so the owner can clear it", () => {
    expect(checkPitchDetails(details)).toEqual({
      ok: true,
      input: {
        name: "Hydra Arena",
        description: "",
        address: "Rue de Hydra 12",
        city: "Algiers",
        lat: 36.7538,
        lng: 3.0588,
        surface: "NATURAL_GRASS",
        amenities: ["LIGHTING"],
        isActive: true,
      },
    });
  });

  it("uses the same rules with its own field ids", () => {
    expect(checkPitchDetails({ ...details, name: "", mapPosition: "3.05, 236.7" })).toEqual({
      ok: false,
      problems: [
        { field: "pitch-details-name", message: "Enter a name of at least 2 characters." },
        {
          field: "pitch-details-map-position",
          message: "Latitude goes from -90 to 90 and longitude from -180 to 180. Check the order of the two numbers.",
        },
      ],
    });
  });
});

describe("the option labels", () => {
  it("names each choice in the owner's words", () => {
    expect(SURFACE_OPTIONS.map((o) => o.label)).toEqual(["Artificial turf", "Natural grass", "Indoor parquet", "Concrete"]);
    expect(FORMAT_OPTIONS.map((o) => o.label)).toEqual(["5v5", "7v7", "11v11"]);
    expect(BUFFER_OPTIONS.map((o) => o.label)).toEqual([
      "None",
      "5 minutes",
      "10 minutes",
      "15 minutes",
      "20 minutes",
      "25 minutes",
      "30 minutes",
      "45 minutes",
      "1 hour",
    ]);
    expect(LEAD_TIME_OPTIONS.map((o) => [o.value, o.label])).toEqual([
      [0, "Up to kick-off"],
      [30, "30 minutes before"],
      [60, "1 hour before"],
      [120, "2 hours before"],
      [180, "3 hours before"],
      [240, "4 hours before"],
      [360, "6 hours before"],
      [720, "12 hours before"],
      [1440, "24 hours before"],
      [2880, "48 hours before"],
    ]);
    expect(AMENITY_OPTIONS.map((a) => AMENITY_LABELS[a])).toEqual([
      "Floodlights",
      "Changing rooms",
      "Showers",
      "Lockers",
      "Parking",
      "Café",
      "Wi-Fi",
    ]);
    expect(durationLabel(60)).toBe("60 min");
  });
});

describe("the Game Options tab", () => {
  const active = [{ id: "g1", format: "FIVE_A_SIDE", durationMinutes: 60 }] as const;

  it("refuses a second active Game Option with the same Format and length", () => {
    expect(checkGameOptionDraft({ format: "FIVE_A_SIDE", durationMinutes: 60, priceDzd: "3000" }, active)).toEqual({
      ok: false,
      problems: [{ field: "game-option-format", message: "This Pitch already has an active 5v5, 60 min Game Option." }],
    });
  });

  it("lets an edited Game Option keep its own Format and length", () => {
    expect(checkGameOptionDraft({ format: "FIVE_A_SIDE", durationMinutes: 60, priceDzd: "3500" }, active, "g1")).toEqual({
      ok: true,
      input: { format: "FIVE_A_SIDE", durationMinutes: 60, price: { amountMinor: 350_000, currency: "DZD" } },
    });
  });

  it("asks for a price in whole dinars", () => {
    expect(checkGameOptionDraft({ format: "SEVEN_A_SIDE", durationMinutes: 90, priceDzd: "8,5" }, active)).toEqual({
      ok: false,
      problems: [{ field: "game-option-price", message: "Enter a price above 0, in whole dinars." }],
    });
  });
});

describe("a Game Option's new price", () => {
  const active = [{ id: "g1", format: "FIVE_A_SIDE", durationMinutes: 60 }] as const;

  it("can change on an inactive Game Option while an active one has the same Format and length", () => {
    const inactive = { id: "g2", format: "FIVE_A_SIDE", durationMinutes: 60, isActive: false } as const;
    expect(checkGameOptionPrice(inactive, "4000", active)).toEqual({ ok: true, input: { amountMinor: 400_000, currency: "DZD" } });
  });

  it("asks for a price in whole dinars", () => {
    const option = { id: "g1", format: "FIVE_A_SIDE", durationMinutes: 60, isActive: true } as const;
    expect(checkGameOptionPrice(option, "0", active)).toEqual({
      ok: false,
      problems: [{ field: "game-option-price", message: "Enter a price above 0, in whole dinars." }],
    });
  });
});
