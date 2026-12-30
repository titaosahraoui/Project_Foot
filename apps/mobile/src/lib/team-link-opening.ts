import { canOpenOver, isSheet } from "./quiet-moment";
import { teamCodeFromLink } from "./team-link";

/** How long a code waits for a Player to sign in or create an account. */
const KEPT_FOR_MS = 60 * 60 * 1000;

/** Whether "Where do you play?" still has to come first. `checking` until the app knows. */
export type CitiesQuestion = "due" | "checking" | "none";

/** The links that open the app. */
interface Links {
  /** The one that started it. */
  first: () => Promise<string | null>;
  /** The ones opened while it runs. */
  onNext: (listener: (url: string) => void) => () => void;
}

/** One text kept on the phone (`phoneStorage`). */
interface Storage {
  save: (value: string) => Promise<void>;
  read: () => Promise<string | null>;
  clear: () => Promise<void>;
}

interface AppPages {
  front: () => { name: string; params?: object } | undefined;
  /** Opens "Join a Team" with the code, on top of the tab in front. */
  open: (code: string) => void;
  closeSheet: () => void;
  askWhereYouPlay: () => void;
}

interface KeptCode {
  code: string;
  keptAt: number;
}

function parseKept(saved: string | null): KeptCode | null {
  try {
    return saved ? (JSON.parse(saved) as KeptCode) : null;
  } catch {
    return null;
  }
}

/**
 * Shows the Team of a Team link the Player opened. It only shows it: joining takes a tap on that page.
 * Signed out, the code is kept on the phone while they sign in or create an account.
 */
export function watchTeamLinks(links: Links, storage: Storage, app: AppPages) {
  /** Null while nobody is signed in. */
  let question: CitiesQuestion | null = null;
  let waiting: KeptCode | null = null;
  let asked = false;
  let heard = false;

  // One write at a time, so an older code never lands on top of a newer one.
  let writes: Promise<unknown> = Promise.resolve();
  const write = (change: () => Promise<void>) => {
    writes = writes.then(change).catch(() => undefined);
  };

  const forget = () => {
    waiting = null;
    write(storage.clear.bind(storage));
  };

  const openWaiting = () => {
    if (!waiting) return;
    if (Date.now() - waiting.keptAt > KEPT_FOR_MS) return forget();
    const front = app.front();
    if (front?.name === "WhereYouPlay") asked = true;
    if (!question || question === "checking" || !canOpenOver(front?.name)) return;

    const { code } = waiting;
    const isShown = front?.name === "JoinTeam" && (front.params as { code?: string } | undefined)?.code === code;
    if (isShown) return forget();
    if (isSheet(front?.name)) app.closeSheet();
    if (question === "due" && !asked) {
      // The Player may leave it only when saving fails. Then the Team comes anyway.
      app.askWhereYouPlay();
      return;
    }
    forget();
    app.open(code);
  };

  const hear = (url: string | null) => {
    const code = url && teamCodeFromLink(url);
    if (!code) return;
    heard = true;
    asked = false;
    const kept = { code, keptAt: Date.now() };
    waiting = kept;
    write(() => storage.save(JSON.stringify(kept)));
    openWaiting();
  };

  const stop = links.onNext(hear);
  const start = async () => {
    const first = await links.first().catch(() => null);
    if (!heard) hear(first);
    const saved = await storage.read().catch(() => null);
    // A link opened now is newer than the one kept.
    if (heard) return;
    waiting = parseKept(saved);
    openWaiting();
  };
  void start();

  return {
    stop,
    changePage: openWaiting,
    changeQuestion(next: CitiesQuestion | null) {
      question = next;
      if (!next) asked = false;
      openWaiting();
    },
  };
}
