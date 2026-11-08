import { describe, it, expect } from "vitest";
import type { UserRole } from "@footconnect/shared";
import {
  canAccessAdmin,
  getOwnerNavItems,
  getAdminNavItems,
  isRouteActive,
} from "./owner-navigation-items";

describe("owner navigation items and admin access", () => {
  describe("canAccessAdmin", () => {
    it("refuses access when user has no roles or is undefined", () => {
      expect(canAccessAdmin(undefined)).toBe(false);
      expect(canAccessAdmin([])).toBe(false);
    });

    it("refuses access to Pitch Owners and Players per single-role ADR 0002", () => {
      expect(canAccessAdmin(["PITCH_OWNER"] as UserRole[])).toBe(false);
      expect(canAccessAdmin(["PLAYER"] as UserRole[])).toBe(false);
    });

    it("grants access to Admins", () => {
      expect(canAccessAdmin(["ADMIN"] as UserRole[])).toBe(true);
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
      expect(getAdminNavItems(["PITCH_OWNER"] as UserRole[])).toEqual([]);
      expect(getAdminNavItems(["PLAYER"] as UserRole[])).toEqual([]);
    });

    it("returns Pitch Owners and Disputes for Admins", () => {
      const adminItems = getAdminNavItems(["ADMIN"] as UserRole[]);
      expect(adminItems).toEqual([
        { label: "PITCH OWNERS", href: "/admin/pitch-owners", icon: "👥" },
        { label: "DISPUTES", href: "/admin/disputes", icon: "⚖️" },
      ]);
    });
  });

  describe("isRouteActive", () => {
    it("correctly identifies active route", () => {
      expect(isRouteActive("/", "/")).toBe(true);
      expect(isRouteActive("/", "/requests")).toBe(false);
      expect(isRouteActive("/requests", "/requests")).toBe(true);
      expect(isRouteActive("/admin/disputes", "/admin/disputes")).toBe(true);
      expect(isRouteActive("/admin/disputes", "/admin/match-disputes")).toBe(true);
      expect(isRouteActive("/admin/pitch-owners", "/admin/pitch-owners/create")).toBe(true);
    });
  });
});
