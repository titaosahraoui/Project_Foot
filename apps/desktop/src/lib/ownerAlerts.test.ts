import type { BookingDetailDto, NotificationDto, ViewerActionQueueItem } from "@footconnect/shared";
import { describe, expect, it } from "vitest";
import { createOwnerAlerts, type OwnerAlertPorts } from "./ownerAlerts";

const NOW = new Date("2026-12-28T12:00:00.000Z");

const request = (id: string): ViewerActionQueueItem => ({
  id: `owner_confirmation_${id}`,
  bookingId: id,
  type: "OWNER_CONFIRMATION",
  title: "Booking Request: Hydra Arena",
  description: "Atlas Hydra FC vs Casbah United",
  pitchName: "Hydra Arena",
  deadline: "2026-12-28T13:00:00.000Z",
  canAct: true,
  createdAt: "2026-12-28T09:00:00.000Z",
});
const notice = (id: string, type: string, bookingId: string): NotificationDto => ({
  id,
  recipientUserId: "owner",
  type,
  title: "Booking Cancelled",
  body: "The booking at Hydra Arena was cancelled.",
  resourceType: "booking",
  resourceId: bookingId,
  eventKey: id,
  readAt: null,
  createdAt: "2026-12-28T12:00:00.000Z",
});
const booking = (confirmedAt: string | null) =>
  ({
    confirmedAt,
    startAt: "2026-12-29T19:00:00.000Z",
    pitch: { name: "Hydra Arena" },
    challengerTeam: { name: "Atlas Hydra FC" },
    opponentTeam: { name: "Casbah United" },
  }) as BookingDetailDto;

const A = request("a");
const LINE = "Atlas Hydra FC vs Casbah United · Hydra Arena, Tue 20:00";

/** An owner whose first reading held `waiting` and `before`. Later ones hold what the test puts in `notices`. */
async function signedIn({
  waiting = [],
  before = [],
  ...ports
}: Partial<OwnerAlertPorts> & { waiting?: ViewerActionQueueItem[]; before?: NotificationDto[] } = {}) {
  const world = { notices: before };
  const alerts = createOwnerAlerts({
    getNotifications: async () => world.notices,
    getBooking: async () => booking("2026-12-27T12:00:00.000Z"),
    now: () => NOW,
    ...ports,
  });
  await alerts.read(waiting);
  return { world, alerts };
}

describe("createOwnerAlerts", () => {
  it("raises nothing for what was there at sign-in", async () => {
    const { alerts } = await signedIn({ waiting: [A], before: [notice("n1", "BOOKING_CANCELLED", "a")] });
    expect((await alerts.read([A])).alert).toBeNull();
  });

  it("names the Teams, the Pitch and the time of a new request", async () => {
    const { alerts } = await signedIn();
    expect((await alerts.read([A])).alert).toEqual({
      title: "New Booking request",
      body: LINE,
    });
  });

  it("still alerts for a request when nothing else can be read", async () => {
    const fail = async () => Promise.reject(new Error("offline"));
    const { alerts } = await signedIn({ getNotifications: fail, getBooking: fail });
    expect((await alerts.read([A])).alert).toEqual({
      title: "New Booking request",
      body: "Atlas Hydra FC vs Casbah United · Hydra Arena",
    });
  });

  it("raises a confirmed Booking a Team cancelled, once", async () => {
    const { world, alerts } = await signedIn();
    world.notices = [notice("n1", "BOOKING_CANCELLED", "a")];
    expect(await alerts.read([])).toEqual({
      alert: { title: "Booking cancelled", body: LINE },
      reminders: [],
      cancellations: [LINE],
      tournaments: [],
    });
    expect(await alerts.read([])).toEqual({ alert: null, reminders: [], cancellations: [], tournaments: [] });
  });

  it("ignores a request withdrawn before it was confirmed", async () => {
    const { world, alerts } = await signedIn({ getBooking: async () => booking(null) });
    world.notices = [notice("n1", "BOOKING_CANCELLED", "a")];
    expect(await alerts.read([])).toEqual({ alert: null, reminders: [], cancellations: [], tournaments: [] });
  });

  it("waits until a cancelled Booking can be read", async () => {
    let offline = true;
    const { world, alerts } = await signedIn({
      getBooking: async () => (offline ? Promise.reject(new Error("offline")) : booking("2026-12-27T12:00:00.000Z")),
    });
    world.notices = [notice("n1", "BOOKING_CANCELLED", "a")];
    expect((await alerts.read([])).alert).toBeNull();
    offline = false;
    expect((await alerts.read([])).alert).toEqual({ title: "Booking cancelled", body: LINE });
  });

  it("catches up on a cancellation after a reading that failed", async () => {
    let offline = false;
    const world = { notices: [] as NotificationDto[] };
    const { alerts } = await signedIn({
      getNotifications: async () => (offline ? Promise.reject(new Error("offline")) : world.notices),
    });
    world.notices = [notice("n1", "BOOKING_CANCELLED", "a")];
    offline = true;
    expect((await alerts.read([])).alert).toBeNull();
    offline = false;
    expect((await alerts.read([])).alert?.title).toBe("Booking cancelled");
  });

  it("reminds the owner of a request that is still waiting", async () => {
    const { world, alerts } = await signedIn({ waiting: [A, request("b")] });
    world.notices = [notice("n1", "BOOKING_REQUEST_REMINDER", "a"), notice("n2", "BOOKING_REQUEST_REMINDER", "gone")];
    const reading = await alerts.read([A, request("b")]);
    expect(reading.alert).toEqual({ title: "Answer a Booking request by 14:00", body: LINE });
    expect((await alerts.read([A])).alert).toBeNull();
  });

  it("raises one request once when it and its reminder arrive together", async () => {
    const { world, alerts } = await signedIn();
    world.notices = [notice("n1", "BOOKING_REQUEST_REMINDER", "a")];
    const reading = await alerts.read([A]);
    expect(reading.alert?.title).toBe("New Booking request");
  });

  const news = (id: string, type: string, title: string, resourceType = "tournament_proposal"): NotificationDto => ({
    ...notice(id, type, "t1"),
    title,
    body: "Hydra Cup",
    resourceType,
  });

  it.each([
    "TOURNAMENT_PROPOSED",
    "TOURNAMENT_PROPOSAL_REMINDER",
    "TOURNAMENT_OFFER_CONFIRMED",
    "TOURNAMENT_OFFER_REFUSED",
    "TOURNAMENT_OFFER_EXPIRED",
    "TOURNAMENT_HOST_LEFT",
    "TOURNAMENT_CANCELLED",
  ])("raises %s of a Player's tournament in its own words, once", async (type) => {
    const { world, alerts } = await signedIn();
    world.notices = [news("n1", type, "Something happened")];
    const reading = await alerts.read([]);
    expect(reading.alert).toEqual({ title: "Something happened", body: "Hydra Cup" });
    expect(reading.tournaments.map(({ id }) => id)).toEqual(["n1"]);
    expect((await alerts.read([])).tournaments).toEqual([]);
  });

  it("counts tournaments with the rest, and names them when there is nothing else", async () => {
    const { world, alerts } = await signedIn();
    world.notices = [news("n1", "TOURNAMENT_PROPOSED", "A Player wants to host a tournament"), news("n2", "TOURNAMENT_OFFER_REFUSED", "Your offer was refused")];
    expect((await alerts.read([])).alert).toEqual({
      title: "2 tournament updates",
      body: "A Player wants to host a tournament\nYour offer was refused",
    });
    world.notices = [news("n3", "TOURNAMENT_OFFER_CONFIRMED", "Your offer was accepted")];
    expect((await alerts.read([A])).alert).toEqual({ title: "2 updates", body: "1 new request · 1 about a tournament" });
  });

  it("counts several of one kind, and says what a mix holds", async () => {
    const { world, alerts } = await signedIn();
    const two = [request("a"), request("b")];
    expect((await alerts.read(two)).alert?.title).toBe("2 new Booking requests");

    world.notices = [notice("n1", "BOOKING_CANCELLED", "x"), notice("n2", "BOOKING_CANCELLED", "y")];
    expect((await alerts.read([...two, request("c")])).alert).toEqual({
      title: "3 Booking updates",
      body: "1 new request · 2 cancelled",
    });

    world.notices = [notice("n3", "BOOKING_REQUEST_REMINDER", "a"), notice("n4", "BOOKING_REQUEST_REMINDER", "b")];
    expect((await alerts.read(two)).alert).toEqual({
      title: "2 Booking requests need an answer",
      body: "Their deadlines are close.",
    });
  });
});
