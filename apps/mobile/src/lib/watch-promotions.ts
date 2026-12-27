import type { QueryClient } from "@tanstack/react-query";
import type { AppStateStatus } from "react-native";
import type { PlayerPromotion } from "@footconnect/shared";
import { api } from "./api";
import { isGone } from "./notification-center";
import { playerActivity } from "./player-activity";
import { queryKeys } from "./query-keys";
import { isQuietMoment, SETTLE_MS } from "./quiet-moment";
import { nextStep, promotionKey, type PlayStep } from "./waiting-promotion";

export interface Playback {
  promotion: PlayerPromotion;
  onFinished: () => void;
  onClose: () => void;
}

/** The Promotions each Player has seen since the app started, so a failed mark never plays one twice. */
const shownThisSession = new Map<string, Set<string>>();

function shownTo(userId: string): Set<string> {
  const shown = shownThisSession.get(userId) ?? new Set<string>();
  shownThisSession.set(userId, shown);
  return shown;
}

/** Marks matches as seen. A failure is left alone: the next time the app asks, it marks them again. */
function markSeen(matchNumber: number): void {
  api.markMyMatchesSeen(matchNumber).catch(() => undefined);
}

export function watchPromotions(
  userId: string,
  queryClient: QueryClient,
  route: () => { key: string; name: string } | undefined,
  isActive: () => boolean,
  setPlaying: (stage: Playback | null) => void,
  /** Runs at a quiet moment when the API has said no Promotion waits. It may run more than once. */
  onNothingWaits: () => void = () => undefined,
) {
  let isPlaying = false;
  let finished: PlayStep | null = null;
  let mounted = true;
  let waiting: PlayStep | "recheck" | "asking" | null = null;
  /** The API has answered, so an empty `waiting` means there is no Promotion. */
  let answered = false;
  let lastAsk = 0;
  let arrivedAt = 0;
  let settled: ReturnType<typeof setTimeout> | undefined;
  let page = route()?.key;
  let wasAway = false;

  const acknowledge = () => {
    if (!mounted || !finished || !isActive()) return;
    shownTo(userId).add(promotionKey(finished.promotion));
    markSeen(finished.matchNumber);
    finished = null;
  };

  const playIfQuiet = () => {
    if (!mounted || (!waiting && !answered) || waiting === "asking" || isPlaying || route()?.key !== page) return;
    const quiet = isQuietMoment({
      ...playerActivity(),
      route: route()?.name,
      appActive: isActive(),
      arrivedAt,
      now: Date.now(),
    });
    if (!quiet) return;
    if (!waiting) {
      onNothingWaits();
      return;
    }
    if (waiting === "recheck") {
      void ask();
      return;
    }
    isPlaying = true;
    const playing = waiting;
    setPlaying({
      promotion: playing.promotion,
      onFinished: () => {
        finished = playing;
        acknowledge();
      },
      onClose: () => {
        finished = null;
        isPlaying = false;
        // One thing by itself per arrival: whatever else waits gets the next page.
        arrivedAt = 0;
        setPlaying(null);
      },
    });
    waiting = null;
    // The page underneath may still show the old Division.
    void queryClient.invalidateQueries({ queryKey: queryKeys.playerRating(userId) });
  };

  const arrive = () => {
    arrivedAt = Date.now();
    clearTimeout(settled);
    settled = setTimeout(playIfQuiet, SETTLE_MS + 20);
  };

  const ask = async () => {
    const thisAsk = ++lastAsk;
    waiting = "asking";
    const queryKey = queryKeys.waitingPromotion(userId);
    // A new arrival must not join the previous request still in flight.
    void queryClient.cancelQueries({ queryKey });
    const answer = await queryClient
      .fetchQuery({
        queryKey,
        queryFn: () => api.getMyPromotion(),
        // An API without this endpoint answers 404. Then nothing plays, and nothing waits.
        retry: (failures, error) => failures < 2 && !isGone(error),
        gcTime: 0,
      })
      .catch((error: unknown) => (isGone(error) ? "none" : null));
    if (!mounted || thisAsk !== lastAsk || isPlaying) return;
    answered = answer !== null;
    // Offline, or the API is still waking up: the next page asks again.
    waiting = answer ? null : "recheck";
    if (!answer) return;
    if (answer === "none") {
      playIfQuiet();
      return;
    }
    const step = nextStep(answer, shownTo(userId));
    if (step.do === "markSeen") markSeen(step.matchNumber);
    if (step.do === "play") waiting = step;
    playIfQuiet();
  };

  const changePage = () => {
    const now = route()?.key;
    if (now === page) return;
    page = now;
    // Another device or a later match may have cleared a deferred Promotion.
    if (waiting) {
      ++lastAsk;
      waiting = "recheck";
    }
    arrive();
  };

  const changeState = (state: AppStateStatus) => {
    if (state === "background") wasAway = true;
    if (state !== "active") return;
    acknowledge();
    // Closing the phone's own panels isn't coming back.
    if (!wasAway) {
      // iOS may first report active after the opening page has settled.
      playIfQuiet();
      return;
    }
    wasAway = false;
    if (isPlaying) return;
    arrive();
    void ask();
  };

  arrive();
  void ask();
  return {
    changePage,
    changeState,
    /** Looks again, for when what `onNothingWaits` opens has only just become ready. */
    recheck: playIfQuiet,
    dispose() {
      mounted = false;
      clearTimeout(settled);
    },
  };
}
