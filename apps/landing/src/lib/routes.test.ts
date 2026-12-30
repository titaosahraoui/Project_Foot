import { describe, expect, it } from "vitest";
import { allRoutes, localeOf, pathFor, resolveRoute, routeKey, switchLocale } from "./routes";

describe("pathFor", () => {
  it("puts French at the root and English under /en", () => {
    expect(pathFor("home", "fr")).toBe("/");
    expect(pathFor("pitchOwners", "fr")).toBe("/pitch-owners");
    expect(pathFor("home", "en")).toBe("/en");
    expect(pathFor("pitchOwners", "en")).toBe("/en/pitch-owners");
  });
});

describe("resolveRoute", () => {
  it("resolves every canonical path back to its route", () => {
    for (const { path, locale, page } of allRoutes()) {
      expect(resolveRoute(path)).toEqual({ locale, page });
    }
  });

  it("ignores trailing slashes and letter case", () => {
    expect(resolveRoute("/en/")).toEqual({ locale: "en", page: "home" });
    expect(resolveRoute("/EN/Pitch-Owners/")).toEqual({ locale: "en", page: "pitchOwners" });
    expect(resolveRoute("")).toEqual({ locale: "fr", page: "home" });
  });

  it("returns null for unknown pages", () => {
    expect(resolveRoute("/pricing")).toBeNull();
    expect(resolveRoute("/en/pricing")).toBeNull();
    expect(resolveRoute("/pitch-owners/extra")).toBeNull();
  });

  it("does not serve French under a /fr prefix, so each page has one URL", () => {
    expect(resolveRoute("/fr")).toBeNull();
    expect(resolveRoute("/fr/pitch-owners")).toBeNull();
  });
});

describe("localeOf", () => {
  it("reports the language of a path even when no page lives there", () => {
    expect(localeOf("/en/pricing")).toBe("en");
    expect(localeOf("/pricing")).toBe("fr");
    expect(localeOf("/en")).toBe("en");
    expect(localeOf("/")).toBe("fr");
  });
});

describe("switchLocale", () => {
  it("keeps the visitor on the same page", () => {
    expect(switchLocale({ locale: "fr", page: "pitchOwners" }, "en")).toBe("/en/pitch-owners");
    expect(switchLocale({ locale: "en", page: "home" }, "fr")).toBe("/");
  });
});

describe("allRoutes", () => {
  it("lists every page in both languages, each at its own path", () => {
    const paths = allRoutes().map((route) => route.path);
    expect(paths).toEqual([
      "/",
      "/pitch-owners",
      "/privacy",
      "/delete-account",
      "/join",
      "/en",
      "/en/pitch-owners",
      "/en/privacy",
      "/en/delete-account",
      "/en/join",
    ]);
  });
});

describe("routeKey", () => {
  it("names a page in its language", () => {
    expect(routeKey({ route: { page: "pitchOwners", locale: "en" }, locale: "en" })).toBe(
      "en:pitchOwners",
    );
  });

  it("tells a missing page in French from one in English", () => {
    expect(routeKey({ route: null, locale: "fr" })).toBe("fr:notFound");
    expect(routeKey({ route: null, locale: "en" })).toBe("en:notFound");
  });
});
