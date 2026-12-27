import { QueryClient } from "@tanstack/react-query";
import type { AppStateStatus } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "./api";
import { playerActivity } from "./player-activity";
import { SETTLE_MS } from "./quiet-moment";
import { watchPromotions, type Playback } from "./watch-promotions";

vi.mock("./api", () => ({ api: { getMyPromotion: vi.fn(), markMyMatchesSeen: vi.fn() } }));
vi.mock("./player-activity", () => ({ playerActivity: vi.fn(() => ({ occupied: false, touchedAt: null })) }));

const team = (id: string) => ({ id, name: id, logoUrl: null });
const waiting: Awaited<ReturnType<typeof api.getMyPromotion>> = {
  matchNumber: 7,
  seenMatches: 6,
  promotion: {
    kind: "PROMOTION",
    divisionFrom: 3,
    divisionTo: 4,
    eloFrom: 992,
    eloTo: 1007,
    match: { id: "m7", homeTeam: team("a"), awayTeam: team("b"), homeScore: 3, awayScore: 1 },
  },
};
const get = vi.mocked(api.getMyPromotion);
const mark = vi.mocked(api.markMyMatchesSeen);
const settle = () => vi.advanceTimersByTimeAsync(SETTLE_MS + 25);

function delayNextAnswer() {
  let resolve!: (answer: typeof waiting) => void;
  get.mockImplementationOnce(
    () =>
      new Promise((done) => {
        resolve = done;
      }),
  );
  return (answer: typeof waiting) => resolve(answer);
}

function open(player: string, initial = "HomeMain") {
  let page = initial;
  let state: AppStateStatus = "active";
  const show = vi.fn<(stage: Playback | null) => void>();
  const nothingWaits = vi.fn<() => void>();
  const watcher = watchPromotions(
    player,
    new QueryClient(),
    () => ({ key: page, name: page }),
    () => state === "active",
    show,
    nothingWaits,
  );
  return {
    show,
    nothingWaits,
    recheck: watcher.recheck,
    close: () => show.mock.calls[0][0]!.onClose(),
    finish: () => show.mock.calls[0][0]!.onFinished(),
    go(name: string) {
      page = name;
      watcher.changePage();
    },
    change(next: AppStateStatus) {
      state = next;
      watcher.changeState(next);
    },
    dispose: watcher.dispose,
  };
}

describe("automatic Promotion playback", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    get.mockReset().mockResolvedValue(waiting);
    mark.mockReset().mockImplementation(async () => {
      throw new Error("offline");
    });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("discards a Promotion seen on another device while a form was open", async () => {
    const app = open("other-device", "CreateTeam");
    await settle();
    get.mockResolvedValue({ promotion: null, matchNumber: 7, seenMatches: 7 });
    app.go("HomeMain");
    await settle();
    expect(app.show).not.toHaveBeenCalled();
    expect(mark).not.toHaveBeenCalled();
  });

  it("records an intervening drop instead of playing the old rise", async () => {
    const app = open("drop", "CreateTeam");
    await settle();
    get.mockResolvedValue({ promotion: null, matchNumber: 8, seenMatches: 6 });
    app.go("HomeMain");
    await settle();
    expect(app.show).not.toHaveBeenCalled();
    expect(mark).toHaveBeenCalledWith(8);
  });

  it("ignores a superseded request even if the original page returns", async () => {
    const resolve = delayNextAnswer();
    const app = open("race");
    app.go("CreateTeam");
    await settle();
    expect(get).toHaveBeenCalledTimes(1);
    get.mockResolvedValue({ promotion: null, matchNumber: 7, seenMatches: 7 });
    app.go("HomeMain");
    await settle();
    expect(get).toHaveBeenCalledTimes(2);
    resolve(waiting);
    await settle();
    expect(app.show).not.toHaveBeenCalled();
  });

  it.each(["page", "inactive", "reading", "touch"])("checks %s again after revalidation", async (reason) => {
    const app = open(reason, "CreateTeam");
    await settle();
    const resolve = delayNextAnswer();
    app.go("HomeMain");
    await settle();
    expect(get).toHaveBeenCalledTimes(2);
    if (reason === "page") app.go("ProfileEdit");
    if (reason === "inactive") app.change("inactive");
    if (reason === "reading") await vi.advanceTimersByTimeAsync(3000);
    if (reason === "touch")
      vi.mocked(playerActivity).mockReturnValueOnce({ occupied: false, touchedAt: Date.now() });
    resolve(waiting);
    await settle();
    expect(app.show).not.toHaveBeenCalled();
    app.go("PlayHome");
    app.change("active");
    await settle();
    expect(app.show).toHaveBeenCalledTimes(1);
  });

  it("never falls back to a stale Promotion when the refresh fails", async () => {
    const app = open("missing-endpoint", "CreateTeam");
    await settle();
    get.mockRejectedValueOnce({ status: 404 });
    app.go("HomeMain");
    await settle();
    expect(get).toHaveBeenCalledTimes(2);
    expect(app.show).not.toHaveBeenCalled();
    expect(mark).not.toHaveBeenCalled();
  });

  it("asks again on the next page when the app couldn't find out", async () => {
    get.mockRejectedValue(new TypeError("Network request failed"));
    const app = open("back-online");
    await vi.advanceTimersByTimeAsync(10_000);
    get.mockResolvedValue(waiting);
    app.go("PlayHome");
    await settle();
    expect(app.show).toHaveBeenCalledTimes(1);
  });

  it("suppresses a visible finish for this Player even if marking fails", async () => {
    const app = open("seen");
    await settle();
    app.finish();
    app.dispose();
    const same = open("seen");
    const other = open("different");
    await settle();
    expect(same.show).not.toHaveBeenCalled();
    expect(other.show).toHaveBeenCalledTimes(1);
    expect(mark).toHaveBeenCalledTimes(2);
  });

  it("waits for a direct inactive-to-active return and acknowledges once", async () => {
    const app = open("panel");
    await settle();
    app.change("inactive");
    app.finish();
    expect(mark).not.toHaveBeenCalled();
    app.change("active");
    app.change("active");
    expect(mark).toHaveBeenCalledTimes(1);
    expect(mark).toHaveBeenCalledWith(7);
    expect(get).toHaveBeenCalledTimes(1);
  });

  it.each(["inactive", "background"] as const)("does not suppress a finish lost while %s", async (state) => {
    const app = open(state);
    await settle();
    app.change(state);
    app.finish();
    app.dispose();
    const reopened = open(state);
    await settle();
    expect(reopened.show).toHaveBeenCalledTimes(1);
    expect(mark).not.toHaveBeenCalled();
  });

  describe("something else that wants a quiet moment", () => {
    const nothing = { promotion: null, matchNumber: 7, seenMatches: 7 };

    it("gets one when no Promotion waits", async () => {
      get.mockResolvedValue(nothing);
      const app = open("clear");
      await settle();
      expect(app.nothingWaits).toHaveBeenCalledTimes(1);
    });

    it("waits for a Promotion, while it plays and after it closes, until the next page", async () => {
      const app = open("promotion-first");
      await settle();
      expect(app.show).toHaveBeenCalledTimes(1);
      app.recheck();
      app.finish();
      app.close();
      app.recheck();
      expect(app.nothingWaits).not.toHaveBeenCalled();
      app.go("PlayHome");
      await settle();
      expect(app.nothingWaits).toHaveBeenCalledTimes(1);
    });

    it("waits for the answer about a Promotion", async () => {
      const resolve = delayNextAnswer();
      const app = open("still-asking");
      await settle();
      app.recheck();
      expect(app.nothingWaits).not.toHaveBeenCalled();
      resolve(nothing);
      await vi.advanceTimersByTimeAsync(0);
      expect(app.nothingWaits).toHaveBeenCalledTimes(1);
    });

    it("waits when the app couldn't find out", async () => {
      get.mockRejectedValue(new TypeError("Network request failed"));
      const app = open("offline");
      await vi.advanceTimersByTimeAsync(10_000);
      app.go("PlayHome");
      await settle();
      expect(app.nothingWaits).not.toHaveBeenCalled();
    });

    it("isn't held back by an API from before Promotions", async () => {
      get.mockRejectedValue({ status: 404 });
      const app = open("old-api");
      await settle();
      expect(app.nothingWaits).toHaveBeenCalledTimes(1);
    });

    it("gets no moment over a form, or once the Player is busy", async () => {
      get.mockResolvedValue(nothing);
      const app = open("busy", "CreateTeam");
      await settle();
      app.recheck();
      app.go("HomeMain");
      vi.mocked(playerActivity).mockReturnValueOnce({ occupied: true, touchedAt: null });
      await settle();
      expect(app.nothingWaits).not.toHaveBeenCalled();
      app.recheck();
      expect(app.nothingWaits).toHaveBeenCalledTimes(1);
    });
  });
});
