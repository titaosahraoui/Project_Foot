import { describe, it, expect } from "vitest";
import type { UserRole, ViewerActionQueueItem, ViewerActionQueueResponse } from "@footconnect/shared";
import {
  canAccessAdmin,
  getOwnerNavItems,
  getAdminNavItems,
  getAdminBarItem,
  isAdminArea,
  isRouteActive,
  requestsBadgeCount,
} from "./ownerNavigation";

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
        { label: "TODAY", to: "/", icon: "⚡" },
        { label: "REQUESTS", to: "/requests", icon: "📋" },
        { label: "SCHEDULE", to: "/schedule", icon: "📅" },
        { label: "PITCHES", to: "/pitches", icon: "🏟️" },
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
        { label: "PITCH OWNERS", to: "/admin/pitch-owners", icon: "👥" },
        { label: "DISPUTES", to: "/admin/disputes", icon: "⚖️" },
      ]);
    });
  });

  describe("getAdminBarItem", () => {
    it("gives Admins one ADMIN item in the bottom bar, opening Pitch Owners", () => {
      expect(getAdminBarItem(["ADMIN"] as UserRole[])).toEqual({ label: "ADMIN", to: "/admin/pitch-owners", icon: "🛡️" });
    });

    it("gives everyone else nothing", () => {
      expect(getAdminBarItem(undefined)).toBeNull();
      expect(getAdminBarItem(["PITCH_OWNER"] as UserRole[])).toBeNull();
    });
  });

  describe("isAdminArea", () => {
    it("is true on every Admin page, so the ADMIN item stays active across them", () => {
      expect(isAdminArea("/admin/pitch-owners")).toBe(true);
      expect(isAdminArea("/admin/match-disputes")).toBe(true);
      expect(isAdminArea("/pitches")).toBe(false);
      expect(isAdminArea("/")).toBe(false);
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

  describe("requestsBadgeCount", () => {
    const item = (id: string, type: ViewerActionQueueItem["type"]): ViewerActionQueueItem => ({
      id,
      bookingId: "11111111-1111-4111-8111-111111111111",
      type,
      title: "Booking Request: Pitch 1",
      description: "Team A vs Team B",
      deadline: "2026-12-10T18:00:00.000Z",
      canAct: true,
      createdAt: "2026-12-09T18:00:00.000Z",
    });
    const queue = (fields: Partial<ViewerActionQueueResponse>): ViewerActionQueueResponse => ({
      items: [],
      ownerReportsPending: [],
      captainReviewsPending: [],
      ...fields,
    });

    it("counts the Booking requests waiting for the Pitch Owner", () => {
      const pending = [item("a", "OWNER_CONFIRMATION"), item("b", "OWNER_CONFIRMATION")];
      expect(requestsBadgeCount(queue({ ownerConfirmationsPending: pending, items: pending }))).toBe(2);
    });

    it("falls back to the Booking requests among all items when the API sends no separate list", () => {
      const items = [item("a", "OWNER_CONFIRMATION"), item("b", "OWNER_SCORE"), item("c", "OWNER_CONFIRMATION")];
      expect(requestsBadgeCount(queue({ items }))).toBe(2);
    });

    it("is 0, so the badge stays hidden, before the action queue has loaded or when nothing waits", () => {
      expect(requestsBadgeCount(undefined)).toBe(0);
      expect(requestsBadgeCount(queue({ ownerConfirmationsPending: [] }))).toBe(0);
    });
  });
});
