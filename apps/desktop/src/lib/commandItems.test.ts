import { describe, expect, it } from "vitest";
import { buildCommandItems } from "./commandItems";

describe("buildCommandItems", () => {
  it("lists the owner pages, then Pitches by name, then New Pitch", () => {
    const items = buildCommandItems({
      roles: ["PITCH_OWNER"],
      pitches: [
        { id: "p2", name: "El Biar Grass Park" },
        { id: "p1", name: "Casbah Indoor Five" },
      ],
    });
    expect(items.map((item) => [item.group, item.label])).toEqual([
      ["Go to", "Today"],
      ["Go to", "Requests"],
      ["Go to", "Schedule"],
      ["Go to", "Pitches"],
      ["Pitches", "Casbah Indoor Five"],
      ["Pitches", "El Biar Grass Park"],
      ["Create", "New Pitch"],
    ]);
  });

  it("adds the Admin pages for Admins only", () => {
    expect(buildCommandItems({ roles: ["ADMIN"], pitches: [] }).map((i) => i.label)).toEqual(
      expect.arrayContaining(["Pitch Owners", "Disputes"]),
    );
    expect(buildCommandItems({ roles: ["PITCH_OWNER"], pitches: [] }).map((i) => i.label)).not.toContain("Disputes");
  });

  it("gives every item its own id", () => {
    const ids = buildCommandItems({ roles: ["ADMIN"], pitches: [{ id: "p1", name: "Hydra" }] }).map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
