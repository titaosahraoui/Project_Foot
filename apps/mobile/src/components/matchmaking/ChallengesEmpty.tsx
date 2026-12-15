import { ScreenState } from "@/components/screen";
import type { ChallengeSide } from "../../lib/challenge-words";

/** No challenge on this side yet, and how one arrives. */
function ChallengesEmpty({ side }: { side: ChallengeSide }) {
  return side === "received" ? (
    <ScreenState
      state="empty"
      title="No challenges received"
      message="Teams that see one of your open windows can challenge you. Publish a window to be seen."
    />
  ) : (
    <ScreenState
      state="empty"
      title="No challenges sent"
      message="Open one of your windows and challenge an opponent."
    />
  );
}

export { ChallengesEmpty };
