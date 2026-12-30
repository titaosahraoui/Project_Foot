import type { InsightsBooking } from "@footconnect/shared";
import { describe, expect, it } from "vitest";
import { insightsCsv } from "./insightsExport";

const now = new Date("2027-01-12T20:00:00+01:00");

const booking = (over: Partial<InsightsBooking> = {}): InsightsBooking => ({
  id: "b1",
  source: "DIRECT",
  pitchId: "p1",
  pitchName: "Hydra Arena",
  startAt: "2027-01-09T19:00:00.000Z",
  endAt: "2027-01-09T20:00:00.000Z",
  format: "FIVE_A_SIDE",
  teamNames: null,
  customerName: "Karim",
  priceAmountMinor: 400_000,
  currency: "DZD",
  paymentStatus: "PAID_AT_VENUE",
  status: "BOOKED",
  ...over,
});

/** The file's lines after the headings, without the mark at its start. */
const lines = (...bookings: InsightsBooking[]) => insightsCsv(bookings, now).split("\r\n").slice(1, -1);

describe("the exported file", () => {
  it("opens in Excel with French settings: UTF-8 with its mark, semicolons, and a comma in a price", () => {
    const file = insightsCsv([booking({ customerName: "Café Béjaïa", priceAmountMinor: 400_050 })], now);
    expect(file).toBe(
      "\uFEFFDate;Time;Pitch;Format;Source;Teams or customer;Price (DZD);Payment;State\r\n" +
        "2027-01-09;20:00;Hydra Arena;5v5;Direct;Café Béjaïa;4000,50;Paid;Booked\r\n",
    );
  });

  it("has a line for each Booking, on its Algiers day, with both Teams for one from the app", () => {
    expect(
      lines(
        booking({ source: "FOOTCONNECT", teamNames: ["Atlas", "Kouba"], customerName: null, status: "CONFIRMED", startAt: "2027-01-09T23:30:00.000Z", endAt: "2027-01-10T00:30:00.000Z" }),
        booking({ customerName: null, format: null, status: "DID_NOT_COME", paymentStatus: "WAIVED" }),
      ),
    ).toEqual(["2027-01-10;00:30;Hydra Arena;5v5;FootConnect;Atlas v Kouba;4000;Paid;Confirmed", "2027-01-09;20:00;Hydra Arena;;Direct;;4000;Waived;Didn't come"]);
  });

  it("names the payment as the page adds it up: Unpaid once it's over, Still to come before", () => {
    const payment = (over: Partial<InsightsBooking>) => lines(booking({ paymentStatus: "UNPAID", ...over }))[0]!.split(";")[7];
    expect(payment({ endAt: "2027-01-12T19:00:00.000Z" })).toBe("Unpaid");
    expect(payment({ endAt: "2027-01-12T19:00:00.001Z" })).toBe("Still to come");
    expect(payment({ status: "DID_NOT_COME" })).toBe("Unpaid");
  });

  it("shows a name as text when Excel would run it", () => {
    const customer = (customerName: string) => lines(booking({ customerName }))[0]!.split(";")[5];
    expect(customer("=1+1")).toBe("'=1+1");
    expect(customer("+213 550")).toBe("'+213 550");
    expect(customer("-1")).toBe("'-1");
    expect(customer("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(customer(" =1+1")).toBe("' =1+1");
    expect(customer("Atlas = 1")).toBe("Atlas = 1");
    expect(lines(booking({ teamNames: ["=1+1", "Kouba"], customerName: null }))[0]).toContain(";'=1+1 v Kouba;");
    expect(lines(booking({ pitchName: "=Arena" }))[0]).toContain(";'=Arena;");
  });

  it("keeps a name with a semicolon, a quote or a new line in its own cell", () => {
    expect(lines(booking({ customerName: 'Ali; "Baba"' }))[0]).toContain(';"Ali; ""Baba""";4000;');
    expect(insightsCsv([booking({ customerName: "Ali\n=1+1" })], now)).toContain(';"Ali\n=1+1";4000;');
  });
});
