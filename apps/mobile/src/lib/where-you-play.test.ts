import { describe, expect, it } from "vitest";
import {
  checkWhereYouPlay,
  citiesChange,
  cityTiles,
  defaultHomeCity,
  describeWhereYouPlay,
  isAwayFromCities,
  mayAskWhereYouPlay,
  mayLeaveWhereYouPlay,
  toggleCity,
} from "./where-you-play";

describe("mayAskWhereYouPlay", () => {
  const newPlayer = { cities: [], openCities: ["ALGIERS"] } as const;

  it("asks a Player who hasn't said where they play", () => {
    expect(mayAskWhereYouPlay(newPlayer)).toBe(true);
  });

  it("doesn't ask a Player who has chosen", () => {
    expect(mayAskWhereYouPlay({ ...newPlayer, cities: ["ALGIERS"] })).toBe(false);
  });

  it("never asks with an API from before cities", () => {
    expect(mayAskWhereYouPlay({ ...newPlayer, cities: undefined })).toBe(false);
  });

  it("never asks when there is no city to choose", () => {
    expect(mayAskWhereYouPlay({ ...newPlayer, openCities: undefined })).toBe(false);
    expect(mayAskWhereYouPlay({ ...newPlayer, openCities: [] })).toBe(false);
  });
});

describe("mayLeaveWhereYouPlay", () => {
  it("holds a Player who has no city", () => {
    expect(mayLeaveWhereYouPlay({ cities: [], saveFailed: false })).toBe(false);
  });

  it("lets them go once a city is saved", () => {
    expect(mayLeaveWhereYouPlay({ cities: ["ALGIERS"], saveFailed: false })).toBe(true);
  });

  it("never locks them out of the app when saving fails", () => {
    expect(mayLeaveWhereYouPlay({ cities: [], saveFailed: true })).toBe(true);
  });
});

describe("cityTiles", () => {
  it("lists every city, and says which are coming soon", () => {
    expect(cityTiles(["ALGIERS"], [])).toEqual([
      { city: "ALGIERS", name: "Algiers", chosen: false, comingSoon: false, disabled: false },
      { city: "BLIDA", name: "Blida", chosen: false, comingSoon: true, disabled: true },
      { city: "ORAN", name: "Oran", chosen: false, comingSoon: true, disabled: true },
    ]);
  });

  it("lets a Player take back a chosen city that has closed since", () => {
    expect(cityTiles(["ALGIERS"], ["ORAN"])[2]).toEqual({
      city: "ORAN",
      name: "Oran",
      chosen: true,
      comingSoon: true,
      disabled: false,
    });
  });
});

describe("defaultHomeCity", () => {
  it("is the Captain's first city that is open", () => {
    expect(defaultHomeCity(["ORAN", "ALGIERS"], ["ALGIERS", "BLIDA", "ORAN"])).toBe("ORAN");
    expect(defaultHomeCity(["ORAN", "BLIDA"], ["ALGIERS", "BLIDA"])).toBe("BLIDA");
  });

  it("is the first open city for a Captain with none that is open", () => {
    expect(defaultHomeCity(["ORAN"], ["ALGIERS"])).toBe("ALGIERS");
    expect(defaultHomeCity([], ["ALGIERS"])).toBe("ALGIERS");
  });

  it("is still the Captain's first city when the open ones couldn't load", () => {
    expect(defaultHomeCity(["ORAN"], undefined)).toBe("ORAN");
    expect(defaultHomeCity(undefined, undefined)).toBeUndefined();
  });
});

describe("toggleCity", () => {
  it("keeps the order they were chosen in", () => {
    expect(toggleCity(["ORAN"], "ALGIERS")).toEqual(["ORAN", "ALGIERS"]);
  });

  it("takes a chosen city back", () => {
    expect(toggleCity(["ORAN", "ALGIERS"], "ORAN")).toEqual(["ALGIERS"]);
  });
});

describe("citiesChange", () => {
  it("is nothing while the Player hasn't touched the tiles, whatever another phone saved", () => {
    expect(citiesChange(["ALGIERS"], undefined)).toBeUndefined();
  });

  it("is nothing when the choice ends as it was saved", () => {
    expect(citiesChange(["ALGIERS", "ORAN"], ["ALGIERS", "ORAN"])).toBeUndefined();
    expect(citiesChange([], [])).toBeUndefined();
  });

  it("is the new choice, and a new order counts", () => {
    expect(citiesChange(["ALGIERS", "ORAN"], ["ORAN", "ALGIERS"])).toEqual(["ORAN", "ALGIERS"]);
    expect(citiesChange(["ALGIERS"], [])).toEqual([]);
  });
});

describe("isAwayFromCities", () => {
  const blida = { lat: 36.47, lng: 2.83 };

  it("is false inside any chosen city", () => {
    expect(isAwayFromCities(blida, ["ALGIERS", "BLIDA"])).toBe(false);
  });

  it("is true outside every chosen city", () => {
    expect(isAwayFromCities(blida, ["ALGIERS", "ORAN"])).toBe(true);
  });

  it("is false with no city or no position to compare", () => {
    expect(isAwayFromCities(blida, [])).toBe(false);
    expect(isAwayFromCities(null, ["ALGIERS"])).toBe(false);
  });
});

describe("describeWhereYouPlay", () => {
  it("names the cities in the order chosen, and says location is on", () => {
    expect(describeWhereYouPlay({ cities: ["ORAN", "ALGIERS"], lat: 35.7, lng: -0.63 })).toEqual({
      cities: "Oran, Algiers",
      location: "Location on",
      unanswered: false,
      spoken: "Plays in Oran, Algiers. Location on",
    });
  });

  it("asks a Player with no cities", () => {
    expect(describeWhereYouPlay({ cities: [], lat: null, lng: null })).toEqual({
      cities: "No cities yet",
      location: "Location off",
      unanswered: true,
      spoken: "No cities yet. Location off",
    });
  });

  it("shows only the location with an API from before cities", () => {
    expect(describeWhereYouPlay({ cities: undefined, lat: 36.75, lng: 3.06 })).toEqual({
      cities: null,
      location: "Location on",
      unanswered: false,
      spoken: "Location on",
    });
  });

  it("never shows a coordinate", () => {
    expect(JSON.stringify(describeWhereYouPlay({ cities: ["ALGIERS"], lat: 36.75, lng: 3.06 }))).not.toMatch(/\d/);
  });
});

describe("checkWhereYouPlay", () => {
  it("asks for at least one city", () => {
    expect(checkWhereYouPlay({ cities: [], location: undefined })).toEqual({
      ok: false,
      problems: [{ field: "cities", message: "Choose at least one city." }],
    });
  });

  it("is enough with cities alone, so refusing location never blocks", () => {
    expect(checkWhereYouPlay({ cities: ["ALGIERS"], location: undefined })).toEqual({
      ok: true,
      input: { cities: ["ALGIERS"] },
    });
  });

  it("sends the location with the cities", () => {
    expect(checkWhereYouPlay({ cities: ["ALGIERS"], location: { lat: 36.75, lng: 3.06 } })).toEqual({
      ok: true,
      input: { cities: ["ALGIERS"], lat: 36.75, lng: 3.06 },
    });
  });

  it("clears a location that was removed", () => {
    expect(checkWhereYouPlay({ cities: ["ALGIERS"], location: null })).toEqual({
      ok: true,
      input: { cities: ["ALGIERS"], lat: null, lng: null },
    });
  });
});
