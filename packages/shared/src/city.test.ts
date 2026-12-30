import { describe, expect, it } from "vitest";
import { CITIES, cityAt, citySchema, isInCity, playerCitiesSchema, searchCentre } from "./city";
import { AVAILABILITY_MAX_RADIUS_KM } from "./matchmaking";

const HYDRA = { lat: 36.74, lng: 3.04 };
const ORAN_SEAFRONT = { lat: 35.71, lng: -0.65 };

describe("the city list", () => {
  it("has a name, a centre and a starting radius for each city", () => {
    expect(CITIES).toEqual({
      ALGIERS: { name: "Algiers", centre: { lat: 36.7538, lng: 3.0588 }, startingRadiusKm: 25 },
      BLIDA: { name: "Blida", centre: { lat: 36.47, lng: 2.83 }, startingRadiusKm: 15 },
      ORAN: { name: "Oran", centre: { lat: 35.6971, lng: -0.6308 }, startingRadiusKm: 20 },
    });
  });

  it("only uses starting radiuses a search accepts", () => {
    for (const city of citySchema.options) {
      expect(CITIES[city].startingRadiusKm).toBeLessThanOrEqual(AVAILABILITY_MAX_RADIUS_KM);
    }
  });
});

describe("isInCity", () => {
  it("is true inside the city's starting radius and false in another city", () => {
    expect(isInCity(HYDRA, "ALGIERS")).toBe(true);
    expect(isInCity(HYDRA, "BLIDA")).toBe(false);
    expect(isInCity(HYDRA, "ORAN")).toBe(false);
    expect(isInCity(ORAN_SEAFRONT, "ORAN")).toBe(true);
  });

  it("stops at the starting radius", () => {
    const { lat, lng } = CITIES.BLIDA.centre;
    // One degree of latitude is about 111.19 km, and Blida's radius is 15 km.
    expect(isInCity({ lat: lat + 14.9 / 111.19, lng }, "BLIDA")).toBe(true);
    expect(isInCity({ lat: lat + 15.1 / 111.19, lng }, "BLIDA")).toBe(false);
  });
});

describe("cityAt", () => {
  it("is the city around a place, and none far from all of them", () => {
    expect(cityAt(HYDRA)).toBe("ALGIERS");
    expect(cityAt(ORAN_SEAFRONT)).toBe("ORAN");
    expect(cityAt({ lat: 36.19, lng: 5.41 })).toBeNull(); // Sétif
  });

  it("is the nearest where two of them meet", () => {
    // Boufarik, about 13 km from Blida's centre and 24 km from Algiers'.
    const between = { lat: 36.57, lng: 2.91 };
    expect(isInCity(between, "ALGIERS")).toBe(true);
    expect(cityAt(between)).toBe("BLIDA");
  });
});

describe("searchCentre", () => {
  it("is the saved position when it is in the searched city", () => {
    expect(searchCentre("ALGIERS", HYDRA)).toEqual(HYDRA);
  });

  it("is Oran's centre for a Player in Algiers searching in Oran", () => {
    expect(searchCentre("ORAN", HYDRA)).toEqual(CITIES.ORAN.centre);
  });

  it("is the city's centre when no position is saved", () => {
    expect(searchCentre("BLIDA", null)).toEqual(CITIES.BLIDA.centre);
  });
});

describe("playerCitiesSchema", () => {
  it("accepts one to three cities and keeps their order", () => {
    expect(playerCitiesSchema.parse(["ORAN"])).toEqual(["ORAN"]);
    expect(playerCitiesSchema.parse(["ORAN", "ALGIERS", "BLIDA"])).toEqual(["ORAN", "ALGIERS", "BLIDA"]);
  });

  it.each([
    ["no city", []],
    ["a repeat", ["ALGIERS", "ALGIERS"]],
    ["four cities", ["ALGIERS", "BLIDA", "ORAN", "ALGIERS"]],
    ["an unknown city", ["PARIS"]],
  ])("refuses %s", (_name, cities) => {
    expect(playerCitiesSchema.safeParse(cities).success).toBe(false);
  });
});
