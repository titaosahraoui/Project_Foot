import { describe, expect, it } from "vitest";
import type { AvailableSlot } from "@footconnect/shared";
import {
  assertBookingCompatible,
  type AssertBookingCompatibleInput,
} from "./booking-compatibility";

describe("assertBookingCompatible (unit)", () => {
  const fixedNow = new Date("2026-10-10T12:00:00.000Z");
  const deadline = new Date("2026-10-10T18:00:00.000Z");

  const organizerUserId = "user-organizer-captain-1";
  const challengerTeamId = "team-challenger-1";

  // Challenge window: 2026-10-12 from 18:00 to 21:00 UTC (Monday in Algiers: 19:00 to 22:00 UTC+1)
  const challengeStart = new Date("2026-10-12T18:00:00.000Z");
  const challengeEnd = new Date("2026-10-12T21:00:00.000Z");

  // Algiers coordinates
  const originLat = 36.7538;
  const originLng = 3.0588;
  const radiusKm = 10;

  const defaultSlot: AvailableSlot = {
    startAt: "2026-10-12T18:00:00.000Z",
    endAt: "2026-10-12T19:30:00.000Z",
    price: { amountMinor: 600000, currency: "DZD" },
  };

  const defaultPitch = {
    id: "pitch-1",
    isActive: true,
    lat: 36.7538, // 0 km distance
    lng: 3.0588,
  };

  const defaultGameOption = { format: "FIVE_A_SIDE" as const };

  const defaultChallenge = {
    status: "ACCEPTED" as const,
    bookingDeadline: deadline,
    organizerUserId,
    challengerTeamId,
    format: "FIVE_A_SIDE" as const,
    startAt: challengeStart,
    endAt: challengeEnd,
    originLat,
    originLng,
    radiusKm,
  };

  function createValidInput(
    overrides: Partial<AssertBookingCompatibleInput> = {},
  ): AssertBookingCompatibleInput {
    return {
      challenge: { ...defaultChallenge },
      actorId: organizerUserId,
      isChallengerCaptain: true,
      requestedStartAt: new Date("2026-10-12T18:00:00.000Z"),
      requestedEndAt: new Date("2026-10-12T19:30:00.000Z"), // 90 min
      pitch: { ...defaultPitch },
      gameOption: { ...defaultGameOption },
      availableSlots: [defaultSlot],
      now: fixedNow,
      ...overrides,
    };
  }

  describe("happy path", () => {
    it("accepts a matching booking and returns the Slot's fixed price", () => {
      const result = assertBookingCompatible(createValidInput());

      expect(result.compatible).toBe(true);
      expect(result.durationMinutes).toBe(90);
      expect(result.distanceKm).toBeCloseTo(0, 3);
      expect(result.priceAmountMinor).toBe(600000);
      expect(result.currency).toBe("DZD");
      expect(result.slot).toEqual(defaultSlot);
    });

    it("no longer enforces a 30-180 minute duration on the booked window", () => {
      const slot: AvailableSlot = {
        startAt: "2026-10-12T18:00:00.000Z",
        endAt: "2026-10-12T18:20:00.000Z",
        price: { amountMinor: 1, currency: "DZD" },
      };
      const result = assertBookingCompatible(
        createValidInput({
          requestedEndAt: new Date(slot.endAt),
          availableSlots: [slot],
        }),
      );
      expect(result.durationMinutes).toBe(20);
    });
  });

  describe("challenge status and booking deadline boundaries (stale challenge -> 409 STATE_CONFLICT)", () => {
    it.each([
      "PENDING",
      "DECLINED",
      "CANCELLED",
      "EXPIRED",
    ] as const)("rejects with 409 STATE_CONFLICT when challenge status is %s", (status) => {
      const input = createValidInput({
        challenge: { ...defaultChallenge, status },
      });

      expect(() => assertBookingCompatible(input)).toThrow(
        expect.objectContaining({
          status: 409,
          code: "STATE_CONFLICT",
        }),
      );
    });

    it("rejects when booking deadline is missing or null", () => {
      const input = createValidInput({
        challenge: { ...defaultChallenge, bookingDeadline: null },
      });

      expect(() => assertBookingCompatible(input)).toThrow(
        expect.objectContaining({
          status: 409,
          code: "STATE_CONFLICT",
        }),
      );
    });

    it("accepts when clock is 1 millisecond before booking deadline", () => {
      const input = createValidInput({
        now: new Date(deadline.getTime() - 1),
      });

      const result = assertBookingCompatible(input);
      expect(result.compatible).toBe(true);
    });

    it("rejects with 409 STATE_CONFLICT when clock is exactly at booking deadline", () => {
      const input = createValidInput({
        now: new Date(deadline.getTime()),
      });

      expect(() => assertBookingCompatible(input)).toThrow(
        expect.objectContaining({
          status: 409,
          code: "STATE_CONFLICT",
          message: expect.stringContaining("booking deadline has passed"),
        }),
      );
    });

    it("rejects with 409 STATE_CONFLICT when clock is past booking deadline", () => {
      const input = createValidInput({
        now: new Date(deadline.getTime() + 1000),
      });

      expect(() => assertBookingCompatible(input)).toThrow(
        expect.objectContaining({
          status: 409,
          code: "STATE_CONFLICT",
        }),
      );
    });
  });

  describe("actor authorization and captaincy (agreement mismatch -> 422 CONDITIONS_VIOLATION)", () => {
    it("rejects with 422 CONDITIONS_VIOLATION when actor is not the challenge organizer", () => {
      const input = createValidInput({
        actorId: "different-user-id",
      });

      expect(() => assertBookingCompatible(input)).toThrow(
        expect.objectContaining({
          status: 422,
          code: "CONDITIONS_VIOLATION",
          message: expect.stringContaining("not the agreed challenge organizer"),
        }),
      );
    });

    it("rejects with 422 CONDITIONS_VIOLATION when actor is organizer but isChallengerCaptain is false", () => {
      const input = createValidInput({
        isChallengerCaptain: false,
      });

      expect(() => assertBookingCompatible(input)).toThrow(
        expect.objectContaining({
          status: 422,
          code: "CONDITIONS_VIOLATION",
          message: expect.stringContaining("not an active captain"),
        }),
      );
    });

    it("rejects with 422 CONDITIONS_VIOLATION when challengerMemberships does not include actor as CAPTAIN", () => {
      const input = createValidInput({
        isChallengerCaptain: undefined,
        challengerMemberships: [
          { userId: organizerUserId, role: "PLAYER", status: "ACTIVE" },
        ],
      });

      expect(() => assertBookingCompatible(input)).toThrow(
        expect.objectContaining({
          status: 422,
          code: "CONDITIONS_VIOLATION",
        }),
      );
    });

    it("rejects with 422 CONDITIONS_VIOLATION when captain membership is inactive", () => {
      const input = createValidInput({
        isChallengerCaptain: undefined,
        challengerMemberships: [
          { userId: organizerUserId, role: "CAPTAIN", status: "SUSPENDED" },
        ],
      });

      expect(() => assertBookingCompatible(input)).toThrow(
        expect.objectContaining({
          status: 422,
          code: "CONDITIONS_VIOLATION",
        }),
      );
    });

    it("accepts when challengerMemberships confirms actor is active CAPTAIN", () => {
      const input = createValidInput({
        isChallengerCaptain: undefined,
        challengerMemberships: [
          { userId: organizerUserId, role: "CAPTAIN", status: "ACTIVE" },
        ],
      });

      const result = assertBookingCompatible(input);
      expect(result.compatible).toBe(true);
    });

    it("rejects with 422 CONDITIONS_VIOLATION when captain evidence is completely missing", () => {
      const input = createValidInput({
        isChallengerCaptain: undefined,
        challengerMemberships: undefined,
      });

      expect(() => assertBookingCompatible(input)).toThrow(
        expect.objectContaining({
          status: 422,
          code: "CONDITIONS_VIOLATION",
          message: expect.stringContaining("Actor is not an active captain of the challenger team"),
        }),
      );
    });

    it("rejects with 422 CONDITIONS_VIOLATION when challengerMemberships is empty array", () => {
      const input = createValidInput({
        isChallengerCaptain: undefined,
        challengerMemberships: [],
      });

      expect(() => assertBookingCompatible(input)).toThrow(
        expect.objectContaining({
          status: 422,
          code: "CONDITIONS_VIOLATION",
          message: expect.stringContaining("Actor is not an active captain of the challenger team"),
        }),
      );
    });
  });

  describe("window containment boundaries (agreement mismatch -> 422 CONDITIONS_VIOLATION)", () => {
    it("accepts when requested window matches challenge start and end exactly", () => {
      const slot: AvailableSlot = {
        startAt: challengeStart.toISOString(),
        endAt: challengeEnd.toISOString(),
        price: { amountMinor: 900000, currency: "DZD" },
      };
      const input = createValidInput({
        requestedStartAt: challengeStart,
        requestedEndAt: challengeEnd,
        availableSlots: [slot],
      });
      const result = assertBookingCompatible(input);
      expect(result.compatible).toBe(true);
    });

    it("accepts when requested window is strictly inside challenge window", () => {
      const input = createValidInput({
        requestedStartAt: new Date("2026-10-12T18:00:00.000Z"),
        requestedEndAt: new Date("2026-10-12T19:30:00.000Z"),
      });
      const result = assertBookingCompatible(input);
      expect(result.compatible).toBe(true);
    });

    it("rejects with 422 CONDITIONS_VIOLATION when requested start is 1 minute before challenge start", () => {
      const input = createValidInput({
        requestedStartAt: new Date(challengeStart.getTime() - 60000),
        requestedEndAt: new Date("2026-10-12T19:30:00.000Z"),
      });

      expect(() => assertBookingCompatible(input)).toThrow(
        expect.objectContaining({
          status: 422,
          code: "CONDITIONS_VIOLATION",
          message: expect.stringContaining("within the accepted challenge window"),
        }),
      );
    });

    it("rejects with 422 CONDITIONS_VIOLATION when requested end is 1 minute after challenge end", () => {
      const input = createValidInput({
        requestedStartAt: new Date("2026-10-12T18:00:00.000Z"),
        requestedEndAt: new Date(challengeEnd.getTime() + 60000),
      });

      expect(() => assertBookingCompatible(input)).toThrow(
        expect.objectContaining({
          status: 422,
          code: "CONDITIONS_VIOLATION",
          message: expect.stringContaining("within the accepted challenge window"),
        }),
      );
    });

    it("rejects with 422 CONDITIONS_VIOLATION when requested end is before or equal to start", () => {
      const input = createValidInput({
        requestedStartAt: new Date("2026-10-12T18:00:00.000Z"),
        requestedEndAt: new Date("2026-10-12T18:00:00.000Z"),
      });

      expect(() => assertBookingCompatible(input)).toThrow(
        expect.objectContaining({
          status: 422,
          code: "CONDITIONS_VIOLATION",
        }),
      );
    });
  });

  describe("pitch active state and format match (agreement mismatch -> 422 CONDITIONS_VIOLATION)", () => {
    it("rejects with 422 CONDITIONS_VIOLATION when pitch is not active", () => {
      const input = createValidInput({
        pitch: { ...defaultPitch, isActive: false },
      });

      expect(() => assertBookingCompatible(input)).toThrow(
        expect.objectContaining({
          status: 422,
          code: "CONDITIONS_VIOLATION",
          message: expect.stringContaining("not active"),
        }),
      );
    });

    it("rejects with 422 CONDITIONS_VIOLATION when the Game Option format does not match challenge format", () => {
      const input = createValidInput({
        gameOption: { format: "SEVEN_A_SIDE" },
        challenge: { ...defaultChallenge, format: "FIVE_A_SIDE" },
      });

      expect(() => assertBookingCompatible(input)).toThrow(
        expect.objectContaining({
          status: 422,
          code: "CONDITIONS_VIOLATION",
          message: expect.stringContaining("Game Option format (SEVEN_A_SIDE) does not match"),
        }),
      );
    });

    it("accepts when pitch is active and format matches exactly", () => {
      const input = createValidInput({
        gameOption: { format: "SEVEN_A_SIDE" },
        challenge: { ...defaultChallenge, format: "SEVEN_A_SIDE" },
      });

      const result = assertBookingCompatible(input);
      expect(result.compatible).toBe(true);
    });
  });

  describe("pitch distance and radius boundaries (agreement mismatch -> 422 CONDITIONS_VIOLATION)", () => {
    it("accepts when pitch is at origin (distance 0 km)", () => {
      const input = createValidInput({
        pitch: { ...defaultPitch, lat: originLat, lng: originLng },
      });

      const result = assertBookingCompatible(input);
      expect(result.distanceKm).toBeCloseTo(0, 3);
    });

    it("accepts when pitch is within radius (e.g. 2.6 km away with radius 10 km)", () => {
      // Hydra (~2.6 km from Algiers Center)
      const input = createValidInput({
        pitch: { ...defaultPitch, lat: 36.7414, lng: 3.0336 },
        challenge: { ...defaultChallenge, radiusKm: 10 },
      });

      const result = assertBookingCompatible(input);
      expect(result.distanceKm).toBeLessThan(10);
      expect(result.distanceKm).toBeGreaterThan(2);
    });

    it("accepts when pitch distance is exactly at the radius boundary", () => {
      const pitchCoords = { lat: 36.7414, lng: 3.0336 };
      const calculatedDistance = 2.6348412758404094;

      const input = createValidInput({
        pitch: { ...defaultPitch, lat: pitchCoords.lat, lng: pitchCoords.lng },
        challenge: { ...defaultChallenge, radiusKm: calculatedDistance },
      });

      const result = assertBookingCompatible(input);
      expect(result.compatible).toBe(true);
      expect(result.distanceKm).toBeCloseTo(calculatedDistance, 6);
    });

    it("rejects when pitch distance slightly exceeds radius boundary by epsilon", () => {
      const pitchCoords = { lat: 36.7414, lng: 3.0336 };
      const calculatedDistance = 2.6348412758404094;

      const input = createValidInput({
        pitch: { ...defaultPitch, lat: pitchCoords.lat, lng: pitchCoords.lng },
        challenge: { ...defaultChallenge, radiusKm: calculatedDistance - 0.01 },
      });

      expect(() => assertBookingCompatible(input)).toThrow(
        expect.objectContaining({
          status: 422,
          code: "CONDITIONS_VIOLATION",
          message: expect.stringContaining("exceeds accepted radius"),
        }),
      );
    });

    it("rejects with 422 CONDITIONS_VIOLATION when pitch is well beyond accepted radius", () => {
      // Bab Ezzouar (~11.6 km from Algiers Center) with 10 km radius
      const input = createValidInput({
        pitch: { ...defaultPitch, lat: 36.7167, lng: 3.1833 },
        challenge: { ...defaultChallenge, radiusKm: 10 },
      });

      expect(() => assertBookingCompatible(input)).toThrow(
        expect.objectContaining({
          status: 422,
          code: "CONDITIONS_VIOLATION",
          message: expect.stringContaining("exceeds accepted radius"),
        }),
      );
    });
  });

  describe("Slot inventory (unavailable -> 409 INVENTORY_CONFLICT)", () => {
    it("rejects when the start is not among the available Slots", () => {
      const otherSlot: AvailableSlot = {
        startAt: "2026-10-12T16:00:00.000Z",
        endAt: "2026-10-12T17:30:00.000Z",
        price: { amountMinor: 600000, currency: "DZD" },
      };
      for (const availableSlots of [[otherSlot], []]) {
        expect(() => assertBookingCompatible(createValidInput({ availableSlots }))).toThrow(
          expect.objectContaining({ status: 409, code: "INVENTORY_CONFLICT" }),
        );
      }
    });
  });
});
