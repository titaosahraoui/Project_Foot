import { describe, expect, it } from "vitest";
import { orderWindows, windowStatusWords } from "./window-list";

const now = new Date("2026-12-11T20:00:00Z");
const w = (id: string, status: "OPEN" | "MATCHED" | "CANCELLED" | "EXPIRED", startAt: string, endAt: string) => ({
  id,
  status,
  startAt,
  endAt,
});
const dec17Open = w("dec17", "OPEN", "2026-12-17T18:00:00Z", "2026-12-17T20:00:00Z");
const dec20Open = w("dec20", "OPEN", "2026-12-20T18:00:00Z", "2026-12-20T20:00:00Z");
const nov2Cancelled = w("nov2", "CANCELLED", "2026-11-02T18:00:00Z", "2026-11-02T20:00:00Z");
const oct18Matched = w("oct18", "MATCHED", "2026-10-18T18:00:00Z", "2026-10-18T20:00:00Z");

describe("orderWindows", () => {
  it("lists open windows next first and keeps the rest apart", () => {
    const { open, past } = orderWindows([oct18Matched, dec20Open, dec17Open, nov2Cancelled], now);
    expect(open.map((x) => x.id)).toEqual(["dec17", "dec20"]);
    expect(past.map((x) => x.id)).toEqual(["nov2", "oct18"]);
  });

  it("treats an open window that has ended as past", () => {
    expect(orderWindows([{ ...dec17Open, endAt: "2026-12-11T19:00:00Z" }], now).past).toHaveLength(1);
  });

  it("words each status", () => {
    expect(windowStatusWords("OPEN")).toEqual({ kind: "waiting", label: "Open" });
    expect(windowStatusWords("MATCHED")).toEqual({ kind: "confirmed", label: "Matched" });
    expect(windowStatusWords("CANCELLED")).toEqual({ kind: "closed", label: "Closed" });
    expect(windowStatusWords("EXPIRED")).toEqual({ kind: "closed", label: "Expired" });
  });
});
