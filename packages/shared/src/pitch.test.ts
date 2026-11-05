import { describe, expect, it } from "vitest";
import {
  availableSlotQuerySchema,
  bufferMinutesSchema,
  createPitchSchema,
  leadTimeHoursSchema,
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
      format: "FIVE_A_SIDE" as const,
      hourlyRate: { amountMinor: 400000, currency: "DZD" as const },
    };

    it("defaults bufferMinutes to 0 and leadTimeHours to 2", () => {
      const parsed = createPitchSchema.parse(validBase);
      expect(parsed.bufferMinutes).toBe(0);
      expect(parsed.leadTimeHours).toBe(2);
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
});
