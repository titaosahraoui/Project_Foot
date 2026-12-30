import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { watchTeamLinks, type CitiesQuestion } from "./team-link-opening";

const LINK = "https://footconnect.example/en/join#K7M4QX9P";
const MINUTE = 60_000;

/** The phone's storage, which outlives the app. */
function phone(saved: string | null = null) {
  return {
    saved,
    save(value: string) {
      this.saved = value;
      return Promise.resolve();
    },
    read() {
      return Promise.resolve(this.saved);
    },
    clear() {
      this.saved = null;
      return Promise.resolve();
    },
  };
}

const settle = () => vi.advanceTimersByTimeAsync(0);

/** The app, started on `page`. `question` is null while nobody is signed in. */
async function start({
  page = "HomeMain" as string | null,
  question = "none" as CitiesQuestion | null,
  openedWith = null as string | null,
  storage = phone(),
} = {}) {
  let tap!: (url: string) => void;
  let front: { name: string; params?: object } | undefined = page ? { name: page } : undefined;
  const calls = { open: vi.fn(), closeSheet: vi.fn(), askWhereYouPlay: vi.fn() };
  const watcher = watchTeamLinks(
    {
      first: () => Promise.resolve(openedWith),
      onNext: (listener) => {
        tap = listener;
        return () => undefined;
      },
    },
    storage,
    { front: () => front, ...calls },
  );
  watcher.changeQuestion(question);
  await settle();
  return {
    ...calls,
    storage,
    tap: async (url: string) => {
      tap(url);
      await settle();
    },
    changeQuestion: watcher.changeQuestion,
    show(name: string, params?: object) {
      front = { name, params };
      watcher.changePage();
    },
  };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("opening a Team link", () => {
  it("shows its Team at once to a Player who is signed in", async () => {
    const { tap, open, show } = await start();
    await tap(LINK);
    expect(open.mock.calls).toEqual([["K7M4QX9P"]]);
    show("PlayHome");
    expect(open).toHaveBeenCalledOnce();
  });

  it("works when the link starts the app", async () => {
    const { open, show } = await start({ page: null, openedWith: LINK });
    expect(open).not.toHaveBeenCalled();
    show("HomeMain");
    expect(open.mock.calls).toEqual([["K7M4QX9P"]]);
  });

  it("ignores every other address", async () => {
    const { tap, open, storage } = await start({ openedWith: "exp://192.168.1.10:8081" });
    await tap("https://footconnect.example/en/privacy");
    expect(open).not.toHaveBeenCalled();
    expect(storage.saved).toBeNull();
  });

  it("doesn't open the page that is already in front again", async () => {
    const { tap, open, show } = await start();
    show("JoinTeam", { code: "K7M4QX9P" });
    await tap(LINK);
    expect(open).not.toHaveBeenCalled();
  });

  it("closes a sheet first", async () => {
    const { tap, open, closeSheet } = await start({ page: "YourTeams" });
    await tap(LINK);
    expect(closeSheet).toHaveBeenCalledOnce();
    expect(open).toHaveBeenCalledOnce();
  });
});

describe("a code opened while signed out", () => {
  it("waits while the Player creates an account, then shows the Team once", async () => {
    const { tap, open, show, changeQuestion, storage } = await start({ page: "Login", question: null });
    await tap(LINK);
    show("Register");
    vi.advanceTimersByTime(59 * MINUTE);
    changeQuestion("none");
    expect(open).not.toHaveBeenCalled();
    show("HomeMain");
    expect(open.mock.calls).toEqual([["K7M4QX9P"]]);
    await settle();
    expect(storage.saved).toBeNull();
  });

  it("survives the app being closed", async () => {
    const { tap, storage } = await start({ page: "Login", question: null });
    await tap(LINK);
    const again = await start({ storage });
    expect(again.open.mock.calls).toEqual([["K7M4QX9P"]]);
  });

  it("is forgotten after an hour", async () => {
    const { tap, open, show, changeQuestion, storage } = await start({ page: "Login", question: null });
    await tap(LINK);
    vi.advanceTimersByTime(60 * MINUTE + 1);
    changeQuestion("none");
    show("HomeMain");
    expect(open).not.toHaveBeenCalled();
    await settle();
    expect(storage.saved).toBeNull();
  });

  it("gives way to a newer one", async () => {
    const { tap, open, show, changeQuestion } = await start({ page: "Login", question: null });
    await tap(LINK);
    await tap("footconnect://join#ACDEFGHJ");
    changeQuestion("none");
    show("HomeMain");
    expect(open.mock.calls).toEqual([["ACDEFGHJ"]]);
  });

  it("gives way to the link that starts the app", async () => {
    const { tap, storage } = await start({ page: "Login", question: null });
    await tap(LINK);
    const again = await start({ storage, openedWith: "footconnect://join#ACDEFGHJ" });
    expect(again.open.mock.calls).toEqual([["ACDEFGHJ"]]);
  });

  it("isn't stopped by something unreadable on the phone", async () => {
    const { tap, open } = await start({ storage: phone("not JSON") });
    await tap(LINK);
    expect(open).toHaveBeenCalledOnce();
  });
});

describe("a Player who hasn't said where they play", () => {
  it("is asked that first, and then sees the Team", async () => {
    const { tap, open, show, askWhereYouPlay, changeQuestion } = await start({ question: "due" });
    await tap(LINK);
    expect(askWhereYouPlay).toHaveBeenCalledOnce();
    show("WhereYouPlay");
    changeQuestion("none");
    expect(open).not.toHaveBeenCalled();
    show("HomeMain");
    expect(open).toHaveBeenCalledOnce();
  });

  it("sees the Team after Not now, without being asked twice", async () => {
    const { tap, open, show, askWhereYouPlay } = await start({ question: "due" });
    await tap(LINK);
    show("WhereYouPlay");
    show("HomeMain");
    expect(askWhereYouPlay).toHaveBeenCalledOnce();
    expect(open).toHaveBeenCalledOnce();
  });

  it("isn't asked twice when the question was already open", async () => {
    const { tap, open, show, askWhereYouPlay } = await start({ page: "WhereYouPlay", question: "due" });
    await tap(LINK);
    show("HomeMain");
    expect(askWhereYouPlay).not.toHaveBeenCalled();
    expect(open).toHaveBeenCalledOnce();
  });

  it("waits until the app knows whether to ask", async () => {
    const { tap, open, askWhereYouPlay, changeQuestion } = await start({ question: "checking" });
    await tap(LINK);
    expect(open).not.toHaveBeenCalled();
    changeQuestion("due");
    expect(askWhereYouPlay).toHaveBeenCalledOnce();
    expect(open).not.toHaveBeenCalled();
  });
});
