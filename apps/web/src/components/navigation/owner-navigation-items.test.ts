import { describe, it, expect } from "vitest";
import {
  canAccessAdmin,
  getOwnerNavItems,
  getAdminNavItems,
} from "./owner-navigation-items";

describe("owner navigation items and admin access", () => {
  describe("canAccessAdmin", () => {
    it("refuses access when user has no roles or is undefined", () => {
      expect(canAccessAdmin(undefined)).toBe(false);
      expect(canAccessAdmin([])).toBe(false);
    });

    it("refuses access to Pitch Owners and Players", () => {
      expect(canAccessAdmin(["PITCH_OWNER"])).toBe(false);
      expect(canAccessAdmin(["PLAYER"])).toBe(false);
      expect(canAccessAdmin(["PLAYER", "PITCH_OWNER"])).toBe(false);
    });

    it("grants access to Admins", () => {
      expect(canAccessAdmin(["ADMIN"])).toBe(true);
      expect(canAccessAdmin(["ADMIN", "PITCH_OWNER"])).toBe(true);
    });
  });

  describe("getOwnerNavItems", () => {
    it("returns the 4 core owner dashboard navigation items", () => {
      const items = getOwnerNavItems();
      expect(items).toEqual([
        { label: "TODAY", href: "/", icon: "⚡" },
        { label: "REQUESTS", href: "/requests", icon: "📋" },
        { label: "SCHEDULE", href: "/schedule", icon: "📅" },
        { label: "PITCHES", href: "/pitches", icon: "🏟️" },
      ]);
    });
  });

  describe("getAdminNavItems", () => {
    it("returns empty array for non-admins", () => {
      expect(getAdminNavItems(undefined)).toEqual([]);
      expect(getAdminNavItems(["PITCH_OWNER"])).toEqual([]);
    });

    it("returns Pitch Owners and Disputes for Admins", () => {
      const adminItems = getAdminNavItems(["ADMIN"]);
      expect(adminItems).toEqual([
        { label: "PITCH OWNERS", href: "/admin/pitch-owners", icon: "👥" },
        { label: "DISPUTES", href: "/admin/disputes", icon: "⚖️" },
      ]);
    });
  });
});
