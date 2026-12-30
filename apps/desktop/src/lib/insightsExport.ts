import type { InsightsBooking } from "@footconnect/shared";
import { PAYMENT_LABELS } from "./bookingPresentation";
import { getFormatBadge } from "./formatPitch";
import { utcIsoToAlgiersLocal } from "./formatTime";

const HEADINGS = ["Date", "Time", "Pitch", "Format", "Source", "Teams or customer", "Price (DZD)", "Payment", "State"];

const STATES: Record<InsightsBooking["status"], string> = {
  CONFIRMED: "Confirmed",
  BOOKED: "Booked",
  DID_NOT_COME: "Didn't come",
};

/** The payment as Insights adds it up, so the prices of each one total a number on the page. */
function paymentLabel({ paymentStatus, isOver }: InsightsBooking): string {
  if (paymentStatus !== "UNPAID") return PAYMENT_LABELS[paymentStatus];
  return isOver ? "Unpaid" : "Still to come";
}

/** What someone typed. Excel would run one that starts like a formula, and Players choose their Team's name. */
const typedText = (text: string) => (/^\s*[=+\-@]/.test(text) ? `'${text}` : text);

/** In quotes when the text would otherwise end its cell. */
const cell = (text: string) => (/[;"\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text);

/**
 * The Bookings behind Insights as a file for Excel, one line each. Excel with French settings needs the
 * semicolons, a comma in a price and the mark at the start, which says the file is UTF-8.
 */
export function insightsCsv(bookings: readonly InsightsBooking[]): string {
  const rows = bookings.map((b) => {
    const { dateStr, timeStr } = utcIsoToAlgiersLocal(b.startAt);
    return [
      dateStr,
      timeStr,
      typedText(b.pitchName),
      b.format ? getFormatBadge(b.format) : "",
      b.source === "FOOTCONNECT" ? "FootConnect" : "Direct",
      typedText(b.teamNames?.join(" v ") ?? b.customerName ?? ""),
      (b.priceAmountMinor / 100).toFixed(b.priceAmountMinor % 100 === 0 ? 0 : 2).replace(".", ","),
      paymentLabel(b),
      STATES[b.status],
    ];
  });
  return "\uFEFF" + [HEADINGS, ...rows].map((row) => `${row.map(cell).join(";")}\r\n`).join("");
}
