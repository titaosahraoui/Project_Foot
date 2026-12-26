import type { ViewerActionQueueItem } from "@footconnect/shared";
import { describe, expect, it } from "vitest";
import { newRequestsMessage, trackRequests } from "./newRequests";

const request = (id: string): ViewerActionQueueItem => ({
  id,
  type: "OWNER_CONFIRMATION",
  title: "Booking Request: Hydra Arena",
  description: "Casbah United vs Bab El Oued FC",
  pitchName: "Hydra Arena",
  canAct: true,
  createdAt: "2026-12-26T12:00:00.000Z",
});
const ids = (items: ViewerActionQueueItem[]) => items.map((item) => item.id);

describe("trackRequests", () => {
  it("raises nothing for the requests already waiting at sign-in", () => {
    const first = trackRequests(null, [request("a")]);
    expect(first).toMatchObject({ unseen: [], arrived: false, changed: false });
    expect(trackRequests(first, [request("a")])).toMatchObject({ unseen: [], arrived: false, changed: false });
  });

  it("raises a request that arrives, once", () => {
    const second = trackRequests(trackRequests(null, []), [request("a")]);
    expect(second).toMatchObject({ arrived: true, changed: true });
    expect(ids(second.unseen)).toEqual(["a"]);

    const third = trackRequests(second, [request("a")]);
    expect(third).toMatchObject({ arrived: false, changed: false });
    expect(ids(third.unseen)).toEqual(["a"]);
  });

  it("sees an arrival that replaces an answered request, although the count is the same", () => {
    const next = trackRequests(trackRequests(null, [request("a")]), [request("b")]);
    expect(next.arrived).toBe(true);
    expect(ids(next.unseen)).toEqual(["b"]);
  });

  it("forgets an unseen request that was answered, cancelled or expired", () => {
    const arrived = trackRequests(trackRequests(null, []), [request("a"), request("b")]);
    const next = trackRequests(arrived, [request("b")]);
    expect(next).toMatchObject({ arrived: false, changed: true });
    expect(ids(next.unseen)).toEqual(["b"]);
  });

  it("doesn't raise a request again once the owner has seen it", () => {
    const arrived = trackRequests(trackRequests(null, []), [request("a")]);
    expect(trackRequests({ ...arrived, unseen: [] }, [request("a")]).unseen).toEqual([]);
  });
});

describe("newRequestsMessage", () => {
  it("names the Teams and the Pitch of a single request", () => {
    expect(newRequestsMessage([request("a")])).toEqual({
      title: "New Booking request",
      description: "Casbah United vs Bab El Oued FC · Hydra Arena",
    });
  });

  it("counts several requests", () => {
    expect(newRequestsMessage([request("a"), request("b")]).title).toBe("2 new Booking requests");
  });
});
