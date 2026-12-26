import type { NavigationContainerRefWithCurrent, ParamListBase } from "@react-navigation/native";
import { useQueryClient } from "@tanstack/react-query";
import * as React from "react";
import { AppState } from "react-native";
import { watchPromotions, type Playback } from "../../lib/watch-promotions";
import { PromotionStage } from "./PromotionStage";

/**
 * Mount one per signed-in Player, keyed by their id. `onNothingWaits` is what else would like to
 * come up by itself, once it is ready: it gets a quiet moment only when no Promotion waits.
 */
export function WaitingPromotion({
  userId,
  navigationRef,
  onNothingWaits,
}: {
  userId: string;
  navigationRef: NavigationContainerRefWithCurrent<ParamListBase>;
  onNothingWaits: (() => void) | null;
}) {
  const queryClient = useQueryClient();
  const [playing, setPlaying] = React.useState<Playback | null>(null);

  const next = React.useRef(onNothingWaits);
  const recheck = React.useRef<(() => void) | null>(null);

  React.useEffect(() => {
    const watcher = watchPromotions(
      userId,
      queryClient,
      () => navigationRef.getCurrentRoute(),
      () => AppState.currentState === "active",
      setPlaying,
      () => next.current?.(),
    );
    recheck.current = watcher.recheck;
    const stopPages = navigationRef.addListener("state", watcher.changePage);
    const app = AppState.addEventListener("change", watcher.changeState);
    return () => {
      recheck.current = null;
      watcher.dispose();
      stopPages();
      app.remove();
    };
  }, [userId, navigationRef, queryClient]);

  React.useEffect(() => {
    next.current = onNothingWaits;
    if (onNothingWaits) recheck.current?.();
  }, [onNothingWaits]);

  return playing ? <PromotionStage {...playing} /> : null;
}
