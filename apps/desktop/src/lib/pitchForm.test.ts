import { describe, expect, it } from "vitest";
import { buildCreatePitchInput, buildPitchDetailsUpdate, type GameOptionRow, type NewPitchForm, type PitchDetailsForm } from "./pitchForm";

const sevenASide: GameOptionRow = { key: "a", format: "SEVEN_A_SIDE", durationMinutes: 60, priceDzd: "4000" };
const fiveASide: GameOptionRow = { key: "b", format: "FIVE_A_SIDE", durationMinutes: 90, priceDzd: "3500.5" };

const form: NewPitchForm = {
  name: "  Stade El Biar ",
  description: "  ",
  address: " Route de Chéraga ",
  city: " Algiers ",
  lat: "36.7538",
  lng: "3.0588",
  surface: "ARTIFICIAL_TURF",
  amenities: ["LIGHTING", "PARKING"],
  bufferMinutes: 10,
  leadTimeMinutes: 120,
  gameOptions: [sevenASide, fiveASide],
};

describe("buildCreatePitchInput", () => {
  it("trims the text, parses the coordinates and sends prices in DZD minor units", () => {
    expect(buildCreatePitchInput(form)).toEqual({
      ok: true,
      input: {
        name: "Stade El Biar",
        description: undefined,
        address: "Route de Chéraga",
        city: "Algiers",
        lat: 36.7538,
        lng: 3.0588,
        surface: "ARTIFICIAL_TURF",
        amenities: ["LIGHTING", "PARKING"],
        bufferMinutes: 10,
        leadTimeMinutes: 120,
        gameOptions: [
          { format: "SEVEN_A_SIDE", durationMinutes: 60, price: { amountMinor: 400000, currency: "DZD" } },
          { format: "FIVE_A_SIDE", durationMinutes: 90, price: { amountMinor: 350050, currency: "DZD" } },
        ],
        photos: [],
      },
    });
  });

  it("refuses coordinates that are not numbers, including empty and half-typed ones", () => {
    const invalid = { ok: false, error: "Latitude and Longitude must be valid numbers." };
    expect(buildCreatePitchInput({ ...form, lat: "" })).toEqual(invalid);
    expect(buildCreatePitchInput({ ...form, lng: "abc" })).toEqual(invalid);
    expect(buildCreatePitchInput({ ...form, lat: "36.7x" })).toEqual(invalid);
  });

  it("needs at least one Game Option", () => {
    expect(buildCreatePitchInput({ ...form, gameOptions: [] })).toEqual({
      ok: false,
      error: "A Pitch needs at least one Game Option.",
    });
  });

  it("refuses a Game Option price that is zero, negative, empty or not a number", () => {
    const invalid = { ok: false, error: "All Game Option prices must be greater than zero." };
    for (const priceDzd of ["0", "-100", "", "abc"]) {
      const gameOptions = [sevenASide, { ...fiveASide, priceDzd }];
      expect(buildCreatePitchInput({ ...form, gameOptions })).toEqual(invalid);
    }
  });
});

const details: PitchDetailsForm = {
  name: " Stade El Biar ",
  description: " Floodlights until midnight ",
  address: " Route de Chéraga ",
  city: " Algiers ",
  lat: "36.75",
  lng: "-3.05",
  surface: "NATURAL_GRASS",
  amenities: ["SHOWERS"],
  isActive: false,
};

describe("buildPitchDetailsUpdate", () => {
  it("trims the text and parses the coordinates", () => {
    expect(buildPitchDetailsUpdate(details)).toEqual({
      ok: true,
      input: {
        name: "Stade El Biar",
        description: "Floodlights until midnight",
        address: "Route de Chéraga",
        city: "Algiers",
        lat: 36.75,
        lng: -3.05,
        surface: "NATURAL_GRASS",
        amenities: ["SHOWERS"],
        isActive: false,
      },
    });
  });

  it("sends an emptied description, so the owner can clear it", () => {
    const result = buildPitchDetailsUpdate({ ...details, description: "   " });
    expect(result.ok && result.input.description).toBe("");
  });

  it("refuses a latitude outside -90 to 90, or one that is not a number", () => {
    const invalid = { ok: false, error: "Latitude must be between -90 and 90." };
    expect(buildPitchDetailsUpdate({ ...details, lat: "90.1" })).toEqual(invalid);
    expect(buildPitchDetailsUpdate({ ...details, lat: "" })).toEqual(invalid);
    expect(buildPitchDetailsUpdate({ ...details, lat: "-90" }).ok).toBe(true);
  });

  it("refuses a longitude outside -180 to 180, or one that is not a number", () => {
    const invalid = { ok: false, error: "Longitude must be between -180 and 180." };
    expect(buildPitchDetailsUpdate({ ...details, lng: "-180.5" })).toEqual(invalid);
    expect(buildPitchDetailsUpdate({ ...details, lng: "east" })).toEqual(invalid);
    expect(buildPitchDetailsUpdate({ ...details, lng: "180" }).ok).toBe(true);
  });
});
