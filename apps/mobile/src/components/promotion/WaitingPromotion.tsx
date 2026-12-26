import type { NavigationContainerRefWithCurrent, ParamListBase } from "@react-navigation/native";
import { useQueryClient } from "@tanstack/react-query";
import * as React from "react";
import { AppState } from "react-native";
import { watchPromotions, type Playback } from "../../lib/watch-promotions";
import { PromotionStage } from "./PromotionStage";

/** Mount one per signed-in Player, keyed by their id. */
export function WaitingPromotion({
  userId,
  navigationRef,
}: {
  userId: string;
  navigationRef: NavigationContainerRefWithCurrent<ParamListBase>;
}) {
  const queryClient = useQueryClient();
  const [playing, setPlaying] = React.useState<Playback | null>(null);

  React.useEffect(() => {
    const watcher = watchPromotions(
      userId,
      queryClient,
      () => navigationRef.getCurrentRoute(),
      () => AppState.currentState === "active",
      setPlaying,
    );
    const stopPages = navigationRef.addListener("state", watcher.changePage);
    const app = AppState.addEventListener("change", watcher.changeState);
    return () => {
      watcher.dispose();
      stopPages();
      app.remove();
    };
  }, [userId, navigationRef, queryClient]);

  return playing ? <PromotionStage {...playing} /> : null;
}
