import { describe, expect, it } from "vitest";
import { agreedAreaWords, distanceWords, mapsUrl, radiusWords } from "./place-words";

describe("radiusWords", () => {
  it("writes the radius", () => {
    expect(radiusWords(15)).toBe("Within 15 km");
    expect(radiusWords(5)).toBe("Within 5 km");
    expect(radiusWords(7.5)).toBe("Within 7.5 km");
  });
});

describe("agreedAreaWords", () => {
  it("names the city in place of a point", () => {
    expect(agreedAreaWords({ city: "ORAN", radiusKm: 20 })).toBe("Oran, within 20 km of the centre");
    expect(agreedAreaWords({ radiusKm: 10 })).toBe("Within 10 km");
  });
});

describe("mapsUrl", () => {
  const area = { label: "Agreed area", lat: 36.7431, lng: 3.0412 };
  const hydra = { label: "Hydra Arena", address: "Chemin Hydra, Algiers" };
  it("opens the maps app at a position", () => {
    expect(mapsUrl(area, "ios")).toBe("https://maps.apple.com/?ll=36.7431,3.0412&q=Agreed%20area");
    expect(mapsUrl(area, "android")).toBe("geo:36.7431,3.0412?q=36.7431,3.0412(Agreed%20area)");
    expect(mapsUrl(area, "web")).toBe(
      "https://www.google.com/maps/search/?api=1&query=36.7431%2C3.0412",
    );
  });
  it("searches for a Pitch by name and address when there is no position", () => {
    expect(mapsUrl(hydra, "ios")).toBe(
      "https://maps.apple.com/?q=Hydra%20Arena%2C%20Chemin%20Hydra%2C%20Algiers",
    );
    expect(mapsUrl(hydra, "android")).toBe(
      "geo:0,0?q=Hydra%20Arena%2C%20Chemin%20Hydra%2C%20Algiers",
    );
    expect(mapsUrl(hydra, "web")).toBe(
      "https://www.google.com/maps/search/?api=1&query=Hydra%20Arena%2C%20Chemin%20Hydra%2C%20Algiers",
    );
  });
  it("searches by the label alone when there is no address", () => {
    expect(mapsUrl({ label: "Hydra Arena" }, "web")).toBe(
      "https://www.google.com/maps/search/?api=1&query=Hydra%20Arena",
    );
    expect(mapsUrl({ label: "Hydra Arena", address: "" }, "web")).toBe(
      "https://www.google.com/maps/search/?api=1&query=Hydra%20Arena",
    );
  });
  it("treats 0 as a position", () => {
    expect(mapsUrl({ label: "Null Island", lat: 0, lng: 0 }, "web")).toBe(
      "https://www.google.com/maps/search/?api=1&query=0%2C0",
    );
  });
});

describe("distanceWords", () => {
  it("rounds to whole kilometres and says under 1 km below one", () => {
    expect(distanceWords(0.4)).toBe("under 1 km away");
    expect(distanceWords(2.6)).toBe("3 km away");
  });
});
