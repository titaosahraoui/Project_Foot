import type { PlayerPromotion } from "@footconnect/shared";
import type { NavigationContainerRefWithCurrent, ParamListBase } from "@react-navigation/native";
import { useQueryClient } from "@tanstack/react-query";
import * as React from "react";
import { AppState } from "react-native";
import { api } from "../../lib/api";
import { isGone } from "../../lib/notification-center";
import { playerActivity } from "../../lib/player-activity";
import { queryKeys } from "../../lib/query-keys";
import { isQuietMoment, SETTLE_MS } from "../../lib/quiet-moment";
import { nextStep, promotionKey } from "../../lib/waiting-promotion";
import { PromotionStage } from "./PromotionStage";

interface Waiting {
  promotion: PlayerPromotion;
  matchNumber: number;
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

/**
 * Plays a waiting Promotion by itself, once. It asks the API when the app opens and when it comes
 * back, holds the answer until a quiet moment (`isQuietMoment`), and marks it seen when the finished
 * screen appears. Mount one per signed-in Player, keyed by their id: unmounting drops what was asked.
 */
export function WaitingPromotion({
  userId,
  navigationRef,
}: {
  userId: string;
  navigationRef: NavigationContainerRefWithCurrent<ParamListBase>;
}) {
  const queryClient = useQueryClient();
  const [playing, setPlaying] = React.useState<Waiting | null>(null);
  const isPlaying = React.useRef(false);
  /** The match number to mark once the app is in front: the finished screen appeared behind it. */
  const markOnReturn = React.useRef<number | null>(null);

  React.useEffect(() => {
    let mounted = true;
    let waiting: Waiting | null = null;
    let lastAsk = 0;
    let arrivedAt = 0;
    let settled: ReturnType<typeof setTimeout> | undefined;
    let page = navigationRef.getCurrentRoute()?.key;
    let wasAway = false;

    const playIfQuiet = () => {
      if (!waiting || isPlaying.current) return;
      const quiet = isQuietMoment({
        ...playerActivity(),
        route: navigationRef.getCurrentRoute()?.name,
        // iOS can start out "unknown".
        appActive: AppState.currentState !== "background" && AppState.currentState !== "inactive",
        arrivedAt,
        now: Date.now(),
      });
      if (!quiet) return;
      isPlaying.current = true;
      setPlaying(waiting);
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
      waiting = null;
      const answer = await queryClient
        .fetchQuery({
          queryKey: queryKeys.waitingPromotion(userId),
          queryFn: () => api.getMyPromotion(),
          // An API without this endpoint answers 404. Then nothing plays.
          retry: (failures, error) => failures < 2 && !isGone(error),
          gcTime: 0,
        })
        .catch(() => null);
      if (!answer || !mounted || thisAsk !== lastAsk || isPlaying.current) return;
      const step = nextStep(answer, shownTo(userId));
      if (step.do === "markSeen") markSeen(step.matchNumber);
      if (step.do !== "play") return;
      waiting = step;
      playIfQuiet();
    };

    const stopPages = navigationRef.addListener("state", () => {
      const now = navigationRef.getCurrentRoute()?.key;
      if (now === page) return;
      page = now;
      arrive();
    });

    const app = AppState.addEventListener("change", (state) => {
      if (state === "background") wasAway = true;
      if (state !== "active") return;
      if (markOnReturn.current !== null) {
        markSeen(markOnReturn.current);
        markOnReturn.current = null;
      }
      // Closing the phone's own panels isn't coming back.
      if (!wasAway) return;
      wasAway = false;
      if (isPlaying.current) return;
      arrive();
      void ask();
    });

    arrive();
    void ask();
    return () => {
      mounted = false;
      clearTimeout(settled);
      stopPages();
      app.remove();
    };
  }, [userId, navigationRef, queryClient]);

  if (!playing) return null;
  return (
    <PromotionStage
      promotion={playing.promotion}
      onFinished={() => {
        shownTo(userId).add(promotionKey(playing.promotion));
        // Finished behind another app, nobody has seen it yet.
        if (AppState.currentState === "background") markOnReturn.current = playing.matchNumber;
        else markSeen(playing.matchNumber);
      }}
      onClose={() => {
        isPlaying.current = false;
        setPlaying(null);
      }}
    />
  );
}
