import { describe, expect, it } from "vitest";
import type { Money, PitchAvailabilityRule, PitchBlock } from "@footconnect/shared";
import { computeAvailableSlots, getOpenRanges } from "./inventory";

describe("inventory engine (M05-T03)", () => {
  const fixedPrice: Money = { amountMinor: 400000, currency: "DZD" }; // fixed Game Option price

  const sampleRules: PitchAvailabilityRule[] = [
    {
      id: "rule-1",
      pitchId: "pitch-1",
      dayOfWeek: 5, // Friday
      startMinute: 540, // 09:00 Algiers (08:00 UTC)
      endMinute: 720, // 12:00 Algiers (11:00 UTC)
      startTime: "09:00",
      endTime: "12:00",
      timezone: "Africa/Algiers",
      isActive: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    {
      id: "rule-2",
      pitchId: "pitch-1",
      dayOfWeek: 6, // Saturday
      startMinute: 1080, // 18:00 Algiers (17:00 UTC)
      endMinute: 1260, // 21:00 Algiers (20:00 UTC)
      startTime: "18:00",
      endTime: "21:00",
      timezone: "Africa/Algiers",
      isActive: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    {
      id: "rule-3",
      pitchId: "pitch-1",
      dayOfWeek: 0, // Sunday
      startMinute: 600, // 10:00 Algiers (09:00 UTC)
      endMinute: 780, // 13:00 Algiers (12:00 UTC)
      startTime: "10:00",
      endTime: "13:00",
      timezone: "Africa/Algiers",
      isActive: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
  ];

  it("converts Algiers local time to exact UTC slot candidates", () => {
    // Friday 2026-08-21 00:00 UTC to 23:59 UTC
    const from = new Date("2026-08-21T00:00:00.000Z");
    const to = new Date("2026-08-21T23:59:59.999Z");

    const slots = computeAvailableSlots({
      fixedPrice,
      rules: sampleRules,
      blocks: [],
      from,
      to,
      durationMinutes: 60,
    });

    // 09:00-12:00 in Algiers = 08:00-11:00 in UTC (5 slots of 60 min on 30-min grid)
    expect(slots).toHaveLength(5);
    expect(slots[0]).toEqual({
      startAt: "2026-08-21T08:00:00.000Z",
      endAt: "2026-08-21T09:00:00.000Z",
      price: { amountMinor: 400000, currency: "DZD" },
    });
    expect(slots[1]).toEqual({
      startAt: "2026-08-21T08:30:00.000Z",
      endAt: "2026-08-21T09:30:00.000Z",
      price: { amountMinor: 400000, currency: "DZD" },
    });
    expect(slots[2]).toEqual({
      startAt: "2026-08-21T09:00:00.000Z",
      endAt: "2026-08-21T10:00:00.000Z",
      price: { amountMinor: 400000, currency: "DZD" },
    });
    expect(slots[3]?.startAt).toBe("2026-08-21T09:30:00.000Z");
    expect(slots[4]?.startAt).toBe("2026-08-21T10:00:00.000Z");
  });

  it("handles week boundary transition from Saturday to Sunday", () => {
    // Spanning Saturday 2026-08-22 to Sunday 2026-08-23
    const from = new Date("2026-08-22T00:00:00.000Z");
    const to = new Date("2026-08-23T23:59:59.999Z");

    const slots = computeAvailableSlots({
      fixedPrice,
      rules: sampleRules,
      blocks: [],
      from,
      to,
      durationMinutes: 60,
    });

    // Saturday: 18:00-21:00 Algiers = 17:00-20:00 UTC (5 slots on 30-min grid)
    // Sunday: 10:00-13:00 Algiers = 09:00-12:00 UTC (5 slots on 30-min grid)
    expect(slots).toHaveLength(10);

    // Verify chronological order
    expect(slots[0]?.startAt).toBe("2026-08-22T17:00:00.000Z");
    expect(slots[4]?.endAt).toBe("2026-08-22T20:00:00.000Z");
    expect(slots[5]?.startAt).toBe("2026-08-23T09:00:00.000Z");
    expect(slots[9]?.endAt).toBe("2026-08-23T12:00:00.000Z");
  });

  it("gives every Slot the fixed Game Option price whatever the duration", () => {
    const from = new Date("2026-08-21T00:00:00.000Z");
    const to = new Date("2026-08-21T23:59:59.999Z");

    // 90 minutes in a 3-hour (180 min) window yields 4 slots on 30-min grid
    const slots90 = computeAvailableSlots({
      fixedPrice,
      rules: sampleRules,
      blocks: [],
      from,
      to,
      durationMinutes: 90,
    });

    expect(slots90).toHaveLength(4);
    expect(slots90[0]?.price).toEqual(fixedPrice);
    expect(slots90[0]?.startAt).toBe("2026-08-21T08:00:00.000Z");
    expect(slots90[0]?.endAt).toBe("2026-08-21T09:30:00.000Z");
    expect(slots90[1]?.startAt).toBe("2026-08-21T08:30:00.000Z");
    expect(slots90[3]?.startAt).toBe("2026-08-21T09:30:00.000Z");
    expect(slots90[3]?.endAt).toBe("2026-08-21T11:00:00.000Z");

    // 30 minutes in a 3-hour window yields 6 slots
    const slots30 = computeAvailableSlots({
      fixedPrice,
      rules: sampleRules,
      blocks: [],
      from,
      to,
      durationMinutes: 30,
    });
    expect(slots30).toHaveLength(6);
    // 400000 * 30 / 60 = 200000 (2,000 DZD)
    expect(slots30[0]?.price).toEqual(fixedPrice);
  });

  it("subtracts active pitch blocks and preserves non-overlapping slots", () => {
    const from = new Date("2026-08-21T00:00:00.000Z");
    const to = new Date("2026-08-21T23:59:59.999Z");

    // Block the second slot: 09:00-10:00 UTC (10:00-11:00 Algiers)
    const blocks: PitchBlock[] = [
      {
        id: "block-1",
        pitchId: "pitch-1",
        startAt: "2026-08-21T09:00:00.000Z",
        endAt: "2026-08-21T10:00:00.000Z",
        reason: "Field maintenance",
        createdById: "owner-1",
        createdAt: new Date().toISOString(),
        cancelledAt: null,
      },
    ];

    const slots = computeAvailableSlots({
      fixedPrice,
      rules: sampleRules,
      blocks,
      from,
      to,
      durationMinutes: 60,
    });

    // Only slot 1 (08:00-09:00) and slot 3 (10:00-11:00) remain
    expect(slots).toHaveLength(2);
    expect(slots[0]?.startAt).toBe("2026-08-21T08:00:00.000Z");
    expect(slots[0]?.endAt).toBe("2026-08-21T09:00:00.000Z");
    expect(slots[1]?.startAt).toBe("2026-08-21T10:00:00.000Z");
    expect(slots[1]?.endAt).toBe("2026-08-21T11:00:00.000Z");
  });

  it("ignores cancelled pitch blocks", () => {
    const from = new Date("2026-08-21T00:00:00.000Z");
    const to = new Date("2026-08-21T23:59:59.999Z");

    const blocks: PitchBlock[] = [
      {
        id: "block-cancelled",
        pitchId: "pitch-1",
        startAt: "2026-08-21T08:00:00.000Z",
        endAt: "2026-08-21T11:00:00.000Z",
        reason: "Cancelled maintenance",
        createdById: "owner-1",
        createdAt: new Date().toISOString(),
        cancelledAt: new Date().toISOString(), // CANCELLED
      },
    ];

    const slots = computeAvailableSlots({
      fixedPrice,
      rules: sampleRules,
      blocks,
      from,
      to,
      durationMinutes: 60,
    });

    // All 5 slots remain available on 30-min grid
    expect(slots).toHaveLength(5);
  });

  it("subtracts extra blocking ranges for future booking integration", () => {
    const from = new Date("2026-08-21T00:00:00.000Z");
    const to = new Date("2026-08-21T23:59:59.999Z");

    const extraBlocks = [
      {
        startAt: new Date("2026-08-21T08:00:00.000Z"),
        endAt: new Date("2026-08-21T09:00:00.000Z"),
      },
    ];

    const slots = computeAvailableSlots({
      fixedPrice,
      rules: sampleRules,
      blocks: [],
      from,
      to,
      durationMinutes: 60,
      extraBlocks,
    });

    expect(slots).toHaveLength(3);
    expect(slots[0]?.startAt).toBe("2026-08-21T09:00:00.000Z");
  });

  it("rejects invalid date ranges and excessive durations", () => {
    const from = new Date("2026-08-21T10:00:00.000Z");
    const to = new Date("2026-08-21T08:00:00.000Z"); // to before from

    expect(() =>
      computeAvailableSlots({
        fixedPrice,
        rules: sampleRules,
        blocks: [],
        from,
        to,
        durationMinutes: 60,
      }),
    ).toThrow("to timestamp must be after from timestamp");

    // Range exceeding 31 days
    const farTo = new Date("2026-09-25T10:00:00.000Z");
    expect(() =>
      computeAvailableSlots({
        fixedPrice,
        rules: sampleRules,
        blocks: [],
        from,
        to: farTo,
        durationMinutes: 60,
      }),
    ).toThrow("Query range cannot exceed 31 days");

    // Duration outside 30..180
    expect(() =>
      computeAvailableSlots({
        fixedPrice,
        rules: sampleRules,
        blocks: [],
        from,
        to: new Date("2026-08-22T10:00:00.000Z"),
        durationMinutes: 20,
      }),
    ).toThrow("durationMinutes must be between 30 and 180");
  });

  describe("boundary regression cases (M05-T07)", () => {
    it("preserves Africa/Algiers fixed UTC+1 offset without daylight saving shifts across summer and winter", () => {
      // Winter: Friday 2026-01-16. Rule: 18:00 to 20:00 local Algiers (startMinute 1080, endMinute 1200)
      const winterFridayRule: PitchAvailabilityRule = {
        id: "winter-rule",
        pitchId: "pitch-1",
        dayOfWeek: 5,
        startMinute: 1080, // 18:00
        endMinute: 1200, // 20:00
        startTime: "18:00",
        endTime: "20:00",
        timezone: "Africa/Algiers",
        isActive: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const winterFrom = new Date("2026-01-16T00:00:00.000Z");
      const winterTo = new Date("2026-01-16T23:59:59.999Z");

      const winterSlots = computeAvailableSlots({
        fixedPrice,
        rules: [winterFridayRule],
        blocks: [],
        from: winterFrom,
        to: winterTo,
        durationMinutes: 60,
      });

      expect(winterSlots).toHaveLength(3);
      // 18:00 Algiers = 17:00 UTC in January
      expect(winterSlots[0]?.startAt).toBe("2026-01-16T17:00:00.000Z");
      expect(winterSlots[0]?.endAt).toBe("2026-01-16T18:00:00.000Z");
      expect(winterSlots[1]?.startAt).toBe("2026-01-16T17:30:00.000Z");
      expect(winterSlots[2]?.startAt).toBe("2026-01-16T18:00:00.000Z");
      expect(winterSlots[2]?.endAt).toBe("2026-01-16T19:00:00.000Z");

      // Summer: Friday 2026-07-17. Rule: 18:00 to 20:00 local Algiers.
      // Unlike Europe (which shifts to UTC+2 for CEST), Algeria does NOT observe DST and stays UTC+1.
      const summerFridayRule: PitchAvailabilityRule = {
        ...winterFridayRule,
        id: "summer-rule",
      };

      const summerFrom = new Date("2026-07-17T00:00:00.000Z");
      const summerTo = new Date("2026-07-17T23:59:59.999Z");

      const summerSlots = computeAvailableSlots({
        fixedPrice,
        rules: [summerFridayRule],
        blocks: [],
        from: summerFrom,
        to: summerTo,
        durationMinutes: 60,
      });

      expect(summerSlots).toHaveLength(3);
      // 18:00 Algiers STILL = 17:00 UTC in July (proving fixed UTC+1)
      expect(summerSlots[0]?.startAt).toBe("2026-07-17T17:00:00.000Z");
      expect(summerSlots[0]?.endAt).toBe("2026-07-17T18:00:00.000Z");
      expect(summerSlots[1]?.startAt).toBe("2026-07-17T17:30:00.000Z");
      expect(summerSlots[2]?.startAt).toBe("2026-07-17T18:00:00.000Z");
      expect(summerSlots[2]?.endAt).toBe("2026-07-17T19:00:00.000Z");
    });

    it("verifies exact boundary of 31-day query cap", () => {
      const from = new Date("2026-08-01T00:00:00.000Z");
      const exactly31DaysLater = new Date(from.getTime() + 31 * 24 * 60 * 60 * 1000);

      // Exactly 31 days is allowed
      expect(() =>
        computeAvailableSlots({
          fixedPrice,
          rules: sampleRules,
          blocks: [],
          from,
          to: exactly31DaysLater,
          durationMinutes: 60,
        }),
      ).not.toThrow();

      // 31 days + 1 millisecond exceeds cap
      const over31Days = new Date(exactly31DaysLater.getTime() + 1);
      expect(() =>
        computeAvailableSlots({
          fixedPrice,
          rules: sampleRules,
          blocks: [],
          from,
          to: over31Days,
          durationMinutes: 60,
        }),
      ).toThrow("Query range cannot exceed 31 days");
    });

    it("deduplicates overlapping rules on the same day", () => {
      // Two overlapping rules on Friday:
      // Rule 1: 09:00 - 12:00 (540..720) -> 09:00-10:00, 10:00-11:00, 11:00-12:00
      // Rule 2: 10:00 - 13:00 (600..780) -> 10:00-11:00, 11:00-12:00, 12:00-13:00
      const overlappingRules: PitchAvailabilityRule[] = [
        {
          id: "rule-overlap-1",
          pitchId: "pitch-1",
          dayOfWeek: 5,
          startMinute: 540,
          endMinute: 720,
          startTime: "09:00",
          endTime: "12:00",
          timezone: "Africa/Algiers",
          isActive: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        {
          id: "rule-overlap-2",
          pitchId: "pitch-1",
          dayOfWeek: 5,
          startMinute: 600,
          endMinute: 780,
          startTime: "10:00",
          endTime: "13:00",
          timezone: "Africa/Algiers",
          isActive: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ];

      const from = new Date("2026-08-21T00:00:00.000Z");
      const to = new Date("2026-08-21T23:59:59.999Z");

      const slots = computeAvailableSlots({
        fixedPrice,
        rules: overlappingRules,
        blocks: [],
        from,
        to,
        durationMinutes: 60,
      });

      // On 30-min grid across overlapping 09:00-12:00 and 10:00-13:00 local, exactly 7 unique slots
      expect(slots).toHaveLength(7);
      expect(slots.map((s) => s.startAt)).toEqual([
        "2026-08-21T08:00:00.000Z",
        "2026-08-21T08:30:00.000Z",
        "2026-08-21T09:00:00.000Z",
        "2026-08-21T09:30:00.000Z",
        "2026-08-21T10:00:00.000Z",
        "2026-08-21T10:30:00.000Z",
        "2026-08-21T11:00:00.000Z",
      ]);
    });

    it("seamlessly connects adjacent non-overlapping rules across the rule boundary", () => {
      // Rule 1: Friday 09:00 - 12:00 (540..720)
      // Rule 2: Friday 12:00 - 15:00 (720..900)
      const adjacentRules: PitchAvailabilityRule[] = [
        {
          id: "rule-adj-1",
          pitchId: "pitch-1",
          dayOfWeek: 5,
          startMinute: 540,
          endMinute: 720,
          startTime: "09:00",
          endTime: "12:00",
          timezone: "Africa/Algiers",
          isActive: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        {
          id: "rule-adj-2",
          pitchId: "pitch-1",
          dayOfWeek: 5,
          startMinute: 720,
          endMinute: 900,
          startTime: "12:00",
          endTime: "15:00",
          timezone: "Africa/Algiers",
          isActive: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ];

      const from = new Date("2026-08-21T00:00:00.000Z");
      const to = new Date("2026-08-21T23:59:59.999Z");

      const slots = computeAvailableSlots({
        fixedPrice,
        rules: adjacentRules,
        blocks: [],
        from,
        to,
        durationMinutes: 60,
      });

      // 10 continuous slots across 09:00 to 15:00 local (08:00 to 14:00 UTC) on 30-min grid
      expect(slots).toHaveLength(10);
      expect(slots[0]?.startAt).toBe("2026-08-21T08:00:00.000Z");
      expect(slots[4]?.endAt).toBe("2026-08-21T11:00:00.000Z");
      expect(slots[5]?.startAt).toBe("2026-08-21T11:00:00.000Z");
      expect(slots[9]?.endAt).toBe("2026-08-21T14:00:00.000Z");
    });

    it("verifies partial and inactive closures", () => {
      const from = new Date("2026-08-21T00:00:00.000Z");
      const to = new Date("2026-08-21T23:59:59.999Z");

      // Active closure partially overlaps second slot: 09:15 to 09:45 UTC (10:15 to 10:45 Algiers)
      // Second slot (09:00-10:00 UTC) must be suppressed, while 08:00-09:00 and 10:00-11:00 remain
      const activePartialBlock: PitchBlock = {
        id: "block-partial",
        pitchId: "pitch-1",
        startAt: "2026-08-21T09:15:00.000Z",
        endAt: "2026-08-21T09:45:00.000Z",
        reason: "Spike inspection",
        createdById: "owner-1",
        createdAt: new Date().toISOString(),
        cancelledAt: null,
      };

      // Inactive closure for third slot (10:00-11:00 UTC)
      const inactiveBlock: PitchBlock = {
        id: "block-cancelled-later",
        pitchId: "pitch-1",
        startAt: "2026-08-21T10:00:00.000Z",
        endAt: "2026-08-21T11:00:00.000Z",
        reason: "Rain delay",
        createdById: "owner-1",
        createdAt: new Date().toISOString(),
        cancelledAt: new Date().toISOString(), // CANCELLED
      };

      const slots = computeAvailableSlots({
        fixedPrice,
        rules: sampleRules,
        blocks: [activePartialBlock, inactiveBlock],
        from,
        to,
        durationMinutes: 60,
      });

      expect(slots).toHaveLength(2);
      expect(slots[0]?.startAt).toBe("2026-08-21T08:00:00.000Z");
      expect(slots[1]?.startAt).toBe("2026-08-21T10:00:00.000Z");
    });

    it("serializes the fixed DZD price across all standard match durations", () => {
      const from = new Date("2026-08-21T00:00:00.000Z");
      const to = new Date("2026-08-21T23:59:59.999Z");

      const slots120 = computeAvailableSlots({
        fixedPrice,
        rules: sampleRules,
        blocks: [],
        from,
        to,
        durationMinutes: 120,
      });
      expect(slots120.length).toBeGreaterThan(0);
      expect(slots120[0]?.price).toEqual(fixedPrice);

      const slots180 = computeAvailableSlots({
        fixedPrice,
        rules: sampleRules,
        blocks: [],
        from,
        to,
        durationMinutes: 180,
      });
      expect(slots180.length).toBe(1);
      expect(slots180[0]?.price).toEqual(fixedPrice);
    });
  });

  describe("Slot engine calculation with half-hour grid, Buffer, Lead Time, and injected now (2.2 - Seam B)", () => {
    it("aligns slots on the half-hour grid, including operating hours that do not fit a whole number of games", () => {
      // Operating hours: 09:15 to 12:00 Algiers (startMinute 555, endMinute 720)
      // Since slots must start on :00 or :30, first slot starts at 09:30 (startMinute 570, 08:30 UTC)
      const ruleOddStart: PitchAvailabilityRule = {
        id: "rule-odd-start",
        pitchId: "pitch-1",
        dayOfWeek: 5, // Friday
        startMinute: 555, // 09:15 Algiers
        endMinute: 720, // 12:00 Algiers
        startTime: "09:15",
        endTime: "12:00",
        timezone: "Africa/Algiers",
        isActive: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const from = new Date("2026-08-21T00:00:00.000Z");
      const to = new Date("2026-08-21T23:59:59.999Z");

      const slots = computeAvailableSlots({
        fixedPrice: { amountMinor: 400000, currency: "DZD" },
        rules: [ruleOddStart],
        blocks: [],
        from,
        to,
        durationMinutes: 60,
      });

      // Valid 60-min starts on half-hour grid >= 09:15 and ending <= 12:00:
      // 09:30 (ends 10:30), 10:00 (ends 11:00), 10:30 (ends 11:30), 11:00 (ends 12:00)
      // In UTC (Algiers - 1 hr): 08:30, 09:00, 09:30, 10:00
      expect(slots).toHaveLength(4);
      expect(slots[0]?.startAt).toBe("2026-08-21T08:30:00.000Z");
      expect(slots[1]?.startAt).toBe("2026-08-21T09:00:00.000Z");
      expect(slots[2]?.startAt).toBe("2026-08-21T09:30:00.000Z");
      expect(slots[3]?.startAt).toBe("2026-08-21T10:00:00.000Z");
      expect(slots[3]?.endAt).toBe("2026-08-21T11:00:00.000Z");
    });

    it("generates 90-minute options on a grid of 30-minute starts with fixed Game Option price", () => {
      // Friday 09:00-12:00 Algiers (08:00-11:00 UTC) = 180 min
      // 90-min game on 30-min grid yields starts at:
      // 08:00 (ends 09:30), 08:30 (ends 10:00), 09:00 (ends 10:30), 09:30 (ends 11:00) -> 4 slots
      const from = new Date("2026-08-21T00:00:00.000Z");
      const to = new Date("2026-08-21T23:59:59.999Z");

      const slots = computeAvailableSlots({
        fixedPrice: { amountMinor: 700000, currency: "DZD" },
        rules: sampleRules,
        blocks: [],
        from,
        to,
        durationMinutes: 90,
      });

      expect(slots).toHaveLength(4);
      expect(slots[0]).toEqual({
        startAt: "2026-08-21T08:00:00.000Z",
        endAt: "2026-08-21T09:30:00.000Z",
        price: { amountMinor: 700000, currency: "DZD" },
      });
      expect(slots[1]?.startAt).toBe("2026-08-21T08:30:00.000Z");
      expect(slots[2]?.startAt).toBe("2026-08-21T09:00:00.000Z");
      expect(slots[3]?.startAt).toBe("2026-08-21T09:30:00.000Z");
      expect(slots[3]?.endAt).toBe("2026-08-21T11:00:00.000Z");
    });

    it("enforces Lead Time boundary (exactly at now + Lead Time is allowed, earlier is not)", () => {
      const from = new Date("2026-08-21T00:00:00.000Z");
      const to = new Date("2026-08-21T23:59:59.999Z");

      // Injected now: 06:30 UTC. Lead Time: 2 hours.
      // Earliest allowed slot start: 08:30 UTC (06:30 + 2h).
      // Slots starting at 08:00 UTC must be excluded; 08:30 UTC must be included.
      const now = new Date("2026-08-21T06:30:00.000Z");

      const slots = computeAvailableSlots({
        fixedPrice: { amountMinor: 400000, currency: "DZD" },
        rules: sampleRules,
        blocks: [],
        from,
        to,
        durationMinutes: 60,
        leadTimeMinutes: 120,
        now,
      });

      // Friday 08:00-11:00 UTC normally has starts: 08:00, 08:30, 09:00, 09:30, 10:00
      // 08:00 is before 08:30 -> excluded.
      // 08:30 is exactly now + leadTime -> included.
      expect(slots.map((s) => s.startAt)).toEqual([
        "2026-08-21T08:30:00.000Z",
        "2026-08-21T09:00:00.000Z",
        "2026-08-21T09:30:00.000Z",
        "2026-08-21T10:00:00.000Z",
      ]);

      // If now is 06:31 UTC (cutoff 08:31 UTC), the 08:30 slot (1 minute before) is excluded:
      const nowOneMinuteLater = new Date("2026-08-21T06:31:00.000Z");
      const slotsLater = computeAvailableSlots({
        fixedPrice: { amountMinor: 400000, currency: "DZD" },
        rules: sampleRules,
        blocks: [],
        from,
        to,
        durationMinutes: 60,
        leadTimeMinutes: 120,
        now: nowOneMinuteLater,
      });
      expect(slotsLater.map((s) => s.startAt)).toEqual([
        "2026-08-21T09:00:00.000Z",
        "2026-08-21T09:30:00.000Z",
        "2026-08-21T10:00:00.000Z",
      ]);
    });

    it("applies Buffer after but not before a Blocking Booking", () => {
      const from = new Date("2026-08-21T00:00:00.000Z");
      const to = new Date("2026-08-21T23:59:59.999Z");

      // Booking from 09:00 to 10:00 UTC (10:00 to 11:00 Algiers).
      // Pitch has a 15-minute Buffer.
      // - Slot 08:00 to 09:00 UTC ends at 09:00 -> NOT blocked (Buffer does not apply before booking).
      // - Slot 08:30 to 09:30 UTC overlaps booking -> BLOCKED.
      // - Slot 09:00 to 10:00 UTC overlaps booking -> BLOCKED.
      // - Slot 09:30 to 10:30 UTC overlaps booking -> BLOCKED.
      // - Slot 10:00 to 11:00 UTC starts at 10:00, which overlaps the 15-min buffer (10:00-10:15) -> BLOCKED (gone).
      // - Slot 10:30 to 11:30 UTC starts at 10:30 >= 10:15 -> NOT blocked (next half-hour slot is there).
      const blockingBookings = [
        {
          startAt: new Date("2026-08-21T09:00:00.000Z"),
          endAt: new Date("2026-08-21T10:00:00.000Z"),
        },
      ];

      // Operating hours: 09:00 to 12:30 Algiers (08:00 to 11:30 UTC) so 10:30-11:30 UTC fits.
      const rule: PitchAvailabilityRule = {
        id: "rule-buffer-test",
        pitchId: "pitch-1",
        dayOfWeek: 5,
        startMinute: 540, // 09:00 Algiers
        endMinute: 750, // 12:30 Algiers
        startTime: "09:00",
        endTime: "12:30",
        timezone: "Africa/Algiers",
        isActive: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const slots = computeAvailableSlots({
        fixedPrice: { amountMinor: 400000, currency: "DZD" },
        rules: [rule],
        blocks: [],
        from,
        to,
        durationMinutes: 60,
        blockingBookings,
        bufferMinutes: 15,
      });

      const startTimes = slots.map((s) => s.startAt);
      expect(startTimes).toContain("2026-08-21T08:00:00.000Z"); // Before booking: present
      expect(startTimes).not.toContain("2026-08-21T08:30:00.000Z"); // Overlaps booking: gone
      expect(startTimes).not.toContain("2026-08-21T09:00:00.000Z"); // Booking itself: gone
      expect(startTimes).not.toContain("2026-08-21T09:30:00.000Z"); // Overlaps booking: gone
      expect(startTimes).not.toContain("2026-08-21T10:00:00.000Z"); // Right after booking (buffer conflict): gone
      expect(startTimes).toContain("2026-08-21T10:30:00.000Z"); // Next half-hour slot: present
    });

    it("allows touching edges on Closures (no buffer on closures)", () => {
      const from = new Date("2026-08-21T00:00:00.000Z");
      const to = new Date("2026-08-21T23:59:59.999Z");

      // Closure: 09:00 to 10:00 UTC
      const blocks: PitchBlock[] = [
        {
          id: "closure-1",
          pitchId: "pitch-1",
          startAt: "2026-08-21T09:00:00.000Z",
          endAt: "2026-08-21T10:00:00.000Z",
          reason: "Grass aeration",
          createdById: "owner-1",
          createdAt: new Date().toISOString(),
          cancelledAt: null,
        },
      ];

      const slots = computeAvailableSlots({
        fixedPrice: { amountMinor: 400000, currency: "DZD" },
        rules: sampleRules,
        blocks,
        from,
        to,
        durationMinutes: 60,
        bufferMinutes: 15, // Buffer applies ONLY to bookings, NEVER to closures!
      });

      const startTimes = slots.map((s) => s.startAt);
      // Touching start edge (08:00-09:00) is allowed:
      expect(startTimes).toContain("2026-08-21T08:00:00.000Z");
      // Touching end edge (10:00-11:00) is allowed because closures have NO buffer:
      expect(startTimes).toContain("2026-08-21T10:00:00.000Z");
      // Overlapping slots are excluded:
      expect(startTimes).not.toContain("2026-08-21T08:30:00.000Z");
      expect(startTimes).not.toContain("2026-08-21T09:00:00.000Z");
      expect(startTimes).not.toContain("2026-08-21T09:30:00.000Z");
    });

    it("correctly handles Algiers midnight boundaries across UTC day boundaries", () => {
      // Sunday 00:00 to 02:00 Algiers (startMinute 0, endMinute 120)
      // In UTC, Sunday 00:00 Algiers is Saturday 23:00 UTC.
      const midnightRule: PitchAvailabilityRule = {
        id: "rule-midnight",
        pitchId: "pitch-1",
        dayOfWeek: 0, // Sunday
        startMinute: 0, // 00:00 Algiers
        endMinute: 120, // 02:00 Algiers
        startTime: "00:00",
        endTime: "02:00",
        timezone: "Africa/Algiers",
        isActive: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      // Query Sunday 2026-08-23 in Algiers (from Saturday 23:00 UTC to Sunday 22:59 UTC)
      const from = new Date("2026-08-22T23:00:00.000Z");
      const to = new Date("2026-08-23T22:59:59.999Z");

      const slots = computeAvailableSlots({
        fixedPrice: { amountMinor: 400000, currency: "DZD" },
        rules: [midnightRule],
        blocks: [],
        from,
        to,
        durationMinutes: 60,
      });

      // 60-min slots starting at 00:00, 00:30, 01:00 Algiers:
      // In UTC: Saturday 23:00, Saturday 23:30, Sunday 00:00
      expect(slots).toHaveLength(3);
      expect(slots[0]?.startAt).toBe("2026-08-22T23:00:00.000Z");
      expect(slots[0]?.endAt).toBe("2026-08-23T00:00:00.000Z");
      expect(slots[1]?.startAt).toBe("2026-08-22T23:30:00.000Z");
      expect(slots[1]?.endAt).toBe("2026-08-23T00:30:00.000Z");
      expect(slots[2]?.startAt).toBe("2026-08-23T00:00:00.000Z");
      expect(slots[2]?.endAt).toBe("2026-08-23T01:00:00.000Z");
    });

    it("generates slots across multiple operating hour windows on the same day with no gap slots", () => {
      // Friday Window 1: 09:00-11:00 (08:00-10:00 UTC) -> starts: 08:00, 08:30, 09:00 (for 60m)
      // Friday Window 2: 15:00-17:00 (14:00-16:00 UTC) -> starts: 14:00, 14:30, 15:00 (for 60m)
      const window1: PitchAvailabilityRule = {
        id: "w1",
        pitchId: "pitch-1",
        dayOfWeek: 5,
        startMinute: 540,
        endMinute: 660,
        startTime: "09:00",
        endTime: "11:00",
        timezone: "Africa/Algiers",
        isActive: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      const window2: PitchAvailabilityRule = {
        id: "w2",
        pitchId: "pitch-1",
        dayOfWeek: 5,
        startMinute: 900,
        endMinute: 1020,
        startTime: "15:00",
        endTime: "17:00",
        timezone: "Africa/Algiers",
        isActive: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const from = new Date("2026-08-21T00:00:00.000Z");
      const to = new Date("2026-08-21T23:59:59.999Z");

      const slots = computeAvailableSlots({
        fixedPrice: { amountMinor: 400000, currency: "DZD" },
        rules: [window1, window2],
        blocks: [],
        from,
        to,
        durationMinutes: 60,
      });

      expect(slots).toHaveLength(6);
      expect(slots.map((s) => s.startAt)).toEqual([
        "2026-08-21T08:00:00.000Z",
        "2026-08-21T08:30:00.000Z",
        "2026-08-21T09:00:00.000Z",
        "2026-08-21T14:00:00.000Z",
        "2026-08-21T14:30:00.000Z",
        "2026-08-21T15:00:00.000Z",
      ]);
    });

    it("returns empty results when rules are missing, fully blocked, or before lead time", () => {
      const from = new Date("2026-08-21T00:00:00.000Z");
      const to = new Date("2026-08-21T23:59:59.999Z");

      // 1. No rules
      const emptyNoRules = computeAvailableSlots({
        fixedPrice: { amountMinor: 400000, currency: "DZD" },
        rules: [],
        blocks: [],
        from,
        to,
        durationMinutes: 60,
      });
      expect(emptyNoRules).toEqual([]);

      // 2. All slots before lead time cutoff
      const nowWayAhead = new Date("2026-08-21T15:00:00.000Z");
      const emptyLeadTime = computeAvailableSlots({
        fixedPrice: { amountMinor: 400000, currency: "DZD" },
        rules: sampleRules,
        blocks: [],
        from,
        to,
        durationMinutes: 60,
        now: nowWayAhead,
        leadTimeMinutes: 120,
      });
      expect(emptyLeadTime).toEqual([]);

      // 3. Whole window covered by a closure
      const totalBlock: PitchBlock = {
        id: "total-block",
        pitchId: "pitch-1",
        startAt: "2026-08-21T00:00:00.000Z",
        endAt: "2026-08-21T23:59:59.999Z",
        reason: "Facility closed",
        createdById: "owner-1",
        createdAt: new Date().toISOString(),
        cancelledAt: null,
      };
      const emptyBlocked = computeAvailableSlots({
        fixedPrice: { amountMinor: 400000, currency: "DZD" },
        rules: sampleRules,
        blocks: [totalBlock],
        from,
        to,
        durationMinutes: 60,
      });
      expect(emptyBlocked).toEqual([]);
    });
  });
});

describe("getOpenRanges", () => {
  // 2027-01-01 is a Friday (day 5). Algiers is an hour ahead of UTC.
  const rule = (dayOfWeek: number, startHour: number, endHour: number, isActive = true) => ({
    dayOfWeek,
    startMinute: startHour * 60,
    endMinute: endHour * 60,
    isActive,
  });
  const open = (rules: ReturnType<typeof rule>[], from: string, to: string) =>
    getOpenRanges(rules, new Date(from), new Date(to)).map(
      ({ startAt, endAt }) => `${startAt.toISOString().slice(5, 16)} to ${endAt.toISOString().slice(5, 16)}`,
    );

  it("gives each day its windows in order, and leaves out inactive ones", () => {
    const rules = [rule(5, 18, 23), rule(5, 8, 12), rule(5, 13, 14, false), rule(6, 10, 12)];
    expect(open(rules, "2026-12-31T23:00:00Z", "2027-01-02T23:00:00Z")).toEqual([
      "01-01T07:00 to 01-01T11:00",
      "01-01T17:00 to 01-01T22:00",
      "01-02T09:00 to 01-02T11:00",
    ]);
  });

  it("joins windows that touch across midnight", () => {
    const rules = [rule(5, 20, 24), rule(6, 0, 2)];
    expect(open(rules, "2027-01-01T22:00:00Z", "2027-01-02T00:00:00Z")).toEqual([
      "01-01T19:00 to 01-02T01:00",
    ]);
  });
});
