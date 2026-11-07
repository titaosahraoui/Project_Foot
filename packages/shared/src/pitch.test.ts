import { describe, expect, it } from "vitest";
import {
  availableSlotQuerySchema,
  bufferMinutesSchema,
  createPitchSchema,
  leadTimeHoursSchema,
  pitchDetailSchema,
  pitchSchema,
  setPitchAvailabilityRuleItemSchema,
  updatePitchSchema,
} from "./pitch";

describe("Pitch schemas with Buffer and Lead Time (2.2)", () => {
  describe("bufferMinutesSchema", () => {
    it("accepts valid values between 0 and 60 in 5-minute steps", () => {
      expect(bufferMinutesSchema.parse(0)).toBe(0);
      expect(bufferMinutesSchema.parse(5)).toBe(5);
      expect(bufferMinutesSchema.parse(15)).toBe(15);
      expect(bufferMinutesSchema.parse(30)).toBe(30);
      expect(bufferMinutesSchema.parse(60)).toBe(60);
    });

    it("rejects values not on the 5-minute step", () => {
      expect(() => bufferMinutesSchema.parse(7)).toThrow();
      expect(() => bufferMinutesSchema.parse(1)).toThrow();
      expect(() => bufferMinutesSchema.parse(59)).toThrow();
    });

    it("rejects values outside 0-60", () => {
      expect(() => bufferMinutesSchema.parse(-5)).toThrow();
      expect(() => bufferMinutesSchema.parse(65)).toThrow();
    });
  });

  describe("leadTimeHoursSchema", () => {
    it("accepts valid values between 0 and 48 hours", () => {
      expect(leadTimeHoursSchema.parse(0)).toBe(0);
      expect(leadTimeHoursSchema.parse(2)).toBe(2);
      expect(leadTimeHoursSchema.parse(24)).toBe(24);
      expect(leadTimeHoursSchema.parse(48)).toBe(48);
    });

    it("rejects values outside 0-48", () => {
      expect(() => leadTimeHoursSchema.parse(-1)).toThrow();
      expect(() => leadTimeHoursSchema.parse(49)).toThrow();
    });
  });

  describe("createPitchSchema defaults and validation", () => {
    const validBase = {
      name: "El Biar Arena",
      address: "123 Rue Didouche",
      city: "Algiers",
      lat: 36.75,
      lng: 3.05,
      surface: "ARTIFICIAL_TURF" as const,
      gameOptions: [
        { format: "FIVE_A_SIDE" as const, durationMinutes: 60, price: { amountMinor: 400000, currency: "DZD" as const } },
      ],
    };

    it("defaults bufferMinutes to 0 and leadTimeHours to 2", () => {
      const parsed = createPitchSchema.parse(validBase);
      expect(parsed.bufferMinutes).toBe(0);
      expect(parsed.leadTimeHours).toBe(2);
    });

    it("requires at least one Game Option", () => {
      const { gameOptions: _omit, ...withoutOptions } = validBase;
      expect(() => createPitchSchema.parse(withoutOptions)).toThrow();
      expect(() => createPitchSchema.parse({ ...validBase, gameOptions: [] })).toThrow();
    });

    it("accepts explicit bufferMinutes and leadTimeHours", () => {
      const parsed = createPitchSchema.parse({
        ...validBase,
        bufferMinutes: 15,
        leadTimeHours: 4,
      });
      expect(parsed.bufferMinutes).toBe(15);
      expect(parsed.leadTimeHours).toBe(4);
    });
  });

  describe("updatePitchSchema validation", () => {
    it("accepts valid bufferMinutes and leadTimeHours updates", () => {
      const parsed = updatePitchSchema.parse({
        bufferMinutes: 10,
        leadTimeHours: 6,
      });
      expect(parsed.bufferMinutes).toBe(10);
      expect(parsed.leadTimeHours).toBe(6);
    });

    it("rejects invalid bufferMinutes or leadTimeHours", () => {
      expect(() => updatePitchSchema.parse({ bufferMinutes: 12 })).toThrow();
      expect(() => updatePitchSchema.parse({ leadTimeHours: 50 })).toThrow();
    });
  });

  describe("availableSlotQuerySchema with gameOptionId", () => {
    it("accepts gameOptionId and date range", () => {
      const query = {
        from: "2026-11-06T00:00:00.000Z",
        to: "2026-11-07T00:00:00.000Z",
        gameOptionId: "11111111-1111-4111-8111-111111111111",
      };
      const parsed = availableSlotQuerySchema.parse(query);
      expect(parsed.gameOptionId).toBe("11111111-1111-4111-8111-111111111111");
    });
  });

  describe("pitchSchema & pitchDetailSchema with Supported Formats, fromPrice and gameOptions (2.4)", () => {
    const rawPitch = {
      id: "11111111-1111-4111-8111-111111111111",
      ownerId: "22222222-2222-4222-8222-222222222222",
      name: "Stade Hydra",
      description: "Well maintained",
      address: "10 Boulevard Hydra",
      city: "Algiers",
      lat: 36.75,
      lng: 3.05,
      surface: "ARTIFICIAL_TURF",
      amenities: ["SHOWERS"],
      photos: [],
      bufferMinutes: 0,
      leadTimeHours: 2,
      isActive: true,
      createdAt: "2026-11-01T10:00:00.000Z",
      updatedAt: "2026-11-01T10:00:00.000Z",
      supportedFormats: ["FIVE_A_SIDE", "SEVEN_A_SIDE"],
      fromPrice: { amountMinor: 350000, currency: "DZD" },
    };

    it("pitchSchema validates supportedFormats and fromPrice", () => {
      const parsed = pitchSchema.parse(rawPitch);
      expect(parsed.supportedFormats).toEqual(["FIVE_A_SIDE", "SEVEN_A_SIDE"]);
      expect(parsed.fromPrice).toEqual({ amountMinor: 350000, currency: "DZD" });
    });

    it("pitchDetailSchema validates supportedFormats, fromPrice and gameOptions", () => {
      const rawDetail = {
        ...rawPitch,
        availabilityRules: [],
        slots: [],
        blocks: [],
        gameOptions: [
          {
            id: "33333333-3333-4333-8333-333333333333",
            pitchId: rawPitch.id,
            format: "FIVE_A_SIDE",
            durationMinutes: 60,
            price: { amountMinor: 350000, currency: "DZD" },
            isActive: true,
            createdAt: "2026-11-01T10:00:00.000Z",
            updatedAt: "2026-11-01T10:00:00.000Z",
          },
        ],
      };
      const parsed = pitchDetailSchema.parse(rawDetail);
      expect(parsed.supportedFormats).toEqual(["FIVE_A_SIDE", "SEVEN_A_SIDE"]);
      expect(parsed.fromPrice).toEqual({ amountMinor: 350000, currency: "DZD" });
      expect(parsed.gameOptions).toHaveLength(1);
      expect(parsed.gameOptions[0]?.format).toBe("FIVE_A_SIDE");
    });
  });
});

describe("Operating Hours on the half-hour (2.5)", () => {
  it("accepts half-hour boundaries and refuses others", () => {
    expect(setPitchAvailabilityRuleItemSchema.parse({ dayOfWeek: 1, startMinute: 420, endMinute: 1380 })).toMatchObject({
      startMinute: 420,
      endMinute: 1380,
    });
    expect(() => setPitchAvailabilityRuleItemSchema.parse({ dayOfWeek: 1, startMinute: 425, endMinute: 1380 })).toThrow();
    expect(() => setPitchAvailabilityRuleItemSchema.parse({ dayOfWeek: 1, startTime: "07:00", endTime: "22:45" })).toThrow();
  });
});
