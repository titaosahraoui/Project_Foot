import { describe, expect, it } from "vitest";
import type { Locale } from "@/lib/routes";
import { en } from "./en";
import { fr } from "./fr";

/** Every string in a copy tree, with the path that leads to it. */
function strings(node: unknown, path = ""): Array<{ path: string; text: string }> {
  if (typeof node === "string") return [{ path, text: node }];
  if (Array.isArray(node)) return node.flatMap((item, index) => strings(item, `${path}[${index}]`));
  if (node && typeof node === "object") {
    return Object.entries(node).flatMap(([key, value]) =>
      strings(value, path ? `${path}.${key}` : key),
    );
  }
  return [];
}

/**
 * Words GLOSSARY.md and ADR 0003 rule out: avoided synonyms (Team is never "squad" or "club", Pitch is
 * never "field" or "venue", Booking is never "reservation", a Game Option is never an "hourly rate")
 * and features the product does not have (tiers, testimonials).
 */
const AVOIDED: Record<Locale, RegExp> = {
  en: /\b(squads?|clubs?|fields?|venues?|arenas?|reservations?|hourly|tiers?|testimonials?|package)\b/i,
  fr: /\b(clubs?|escouades?|stades?|tarif horaire|paliers?|témoignages?|squads?)\b/i,
};

describe.each([
  ["en", en],
  ["fr", fr],
] as const)("%s copy", (locale, messages) => {
  it("has no empty text", () => {
    const empty = strings(messages).filter(({ text }) => text.trim() === "");
    expect(empty).toEqual([]);
  });

  it("uses glossary terms only", () => {
    const offending = strings(messages).filter(({ text }) => AVOIDED[locale].test(text));
    expect(offending).toEqual([]);
  });

  it("tells the loop in five steps and covers the three Formats", () => {
    expect(messages.home.loop.steps).toHaveLength(5);
    expect(messages.home.formats.items.map((item) => item.format)).toEqual(["5v5", "7v7", "11v11"]);
  });

  it("gives Pitch Owners four benefits and a prefilled message to request access", () => {
    expect(messages.pitchOwners.benefits.items).toHaveLength(4);
    expect(messages.pitchOwners.contact.message).toContain("FootConnect");
  });
});

describe("fr copy", () => {
  it("has the same entries as the English copy", () => {
    const paths = (messages: unknown) => strings(messages).map(({ path }) => path);
    expect(paths(fr)).toEqual(paths(en));
  });
});
