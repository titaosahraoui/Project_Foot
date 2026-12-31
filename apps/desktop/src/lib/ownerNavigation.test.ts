import { describe, it, expect } from "vitest";
import type { TournamentProposal, UserRole, ViewerActionQueueItem, ViewerActionQueueResponse } from "@footconnect/shared";
import {
  canAccessAdmin,
  getOwnerNavItems,
  getAdminNavItems,
  isRouteActive,
  requestsBadgeCount,
  roleLabel,
  accountInitials,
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
    it("names the owner pages in sentence case, with icon keys", () => {
      expect(getOwnerNavItems(["PITCH_OWNER"])).toEqual([
        { label: "Today", to: "/", icon: "today" },
        { label: "Requests", to: "/requests", icon: "requests" },
        { label: "Schedule", to: "/schedule", icon: "schedule" },
        { label: "Tournaments", to: "/tournaments", icon: "tournaments" },
        { label: "Pitches", to: "/pitches", icon: "pitches" },
        { label: "Insights", to: "/insights", icon: "insights" },
      ]);
    });

    it("leaves Tournaments and Insights out for an Admin, whom the API refuses", () => {
      expect(getOwnerNavItems(["ADMIN"]).map((item) => item.label)).toEqual(["Today", "Requests", "Schedule", "Pitches"]);
    });
  });

  describe("getAdminNavItems", () => {
    it("returns empty array for non-admins", () => {
      expect(getAdminNavItems(undefined)).toEqual([]);
      expect(getAdminNavItems(["PITCH_OWNER"] as UserRole[])).toEqual([]);
      expect(getAdminNavItems(["PLAYER"] as UserRole[])).toEqual([]);
    });

    it("gives Admins Pitch Owners and Disputes", () => {
      expect(getAdminNavItems(["ADMIN"])).toEqual([
        { label: "Pitch Owners", to: "/admin/pitch-owners", icon: "pitch-owners" },
        { label: "Disputes", to: "/admin/disputes", icon: "disputes" },
      ]);
    });
  });

  describe("roleLabel", () => {
    it("names the Role the account menu shows", () => {
      expect(roleLabel(["ADMIN"])).toBe("Admin");
      expect(roleLabel(["PITCH_OWNER"])).toBe("Pitch Owner");
      expect(roleLabel(undefined)).toBeNull();
    });
  });

  describe("accountInitials", () => {
    it("takes the first letters of the first and last names", () => {
      expect(accountInitials("Karim Haddad")).toBe("KH");
      expect(accountInitials("  nadia   el benali ")).toBe("NB");
    });
    it("takes one letter for a one-word name, and none for an empty one", () => {
      expect(accountInitials("Karim")).toBe("K");
      expect(accountInitials("")).toBe("");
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

    it("adds the tournament proposals to answer", () => {
      const pending = [item("a", "OWNER_CONFIRMATION")];
      const proposals = [{ status: "PROPOSED" }, { status: "OFFERED" }] as TournamentProposal[];
      expect(requestsBadgeCount(queue({ ownerConfirmationsPending: pending, items: pending }), proposals)).toBe(2);
      expect(requestsBadgeCount(undefined, proposals)).toBe(1);
    });

    it("is 0, so the badge stays hidden, before the action queue has loaded or when nothing waits", () => {
      expect(requestsBadgeCount(undefined)).toBe(0);
      expect(requestsBadgeCount(queue({ ownerConfirmationsPending: [] }))).toBe(0);
    });
  });
});
