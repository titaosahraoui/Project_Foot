import { describe, expect, it } from "vitest";
import { buildCommandItems } from "./commandItems";

describe("buildCommandItems", () => {
  it("lists the owner pages, then Pitches by name, then what can be created", () => {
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
      ["Go to", "Insights"],
      ["Pitches", "Casbah Indoor Five"],
      ["Pitches", "El Biar Grass Park"],
      ["Create", "New booking"],
      ["Create", "New Pitch"],
    ]);
  });

  it("adds the Admin pages for Admins only", () => {
    expect(buildCommandItems({ roles: ["ADMIN"], pitches: [] }).map((i) => i.label)).toEqual(
      expect.arrayContaining(["Pitch Owners", "Disputes"]),
    );
    expect(buildCommandItems({ roles: ["PITCH_OWNER"], pitches: [] }).map((i) => i.label)).not.toContain("Disputes");
  });

  it("offers New booking only to a Pitch Owner with a Pitch", () => {
    const labels = (role: "ADMIN" | "PITCH_OWNER", pitches: { id: string; name: string }[]) => buildCommandItems({ roles: [role], pitches }).map((i) => i.label);
    expect(labels("PITCH_OWNER", [])).not.toContain("New booking");
    expect(labels("ADMIN", [{ id: "p1", name: "Hydra" }])).not.toContain("New booking");
  });

  it("gives every item its own id", () => {
    const ids = buildCommandItems({ roles: ["ADMIN"], pitches: [{ id: "p1", name: "Hydra" }] }).map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
