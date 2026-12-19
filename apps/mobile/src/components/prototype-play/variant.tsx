/**
 * PROTOTYPE (Spec 16 map, "Play, Challenge and Match in the Stadium direction, tried on your iPhone").
 * Throwaway: lives only on the prototype/play-match branch. Never merge.
 *
 * Play, the Challenge page and the Match page each have two Stadium compositions plus today's
 * screen ("0"), switchable from a pink pill on that screen. Each screen keeps its own choice.
 * The shell stays on Stadium (chosen in #201). Choices live in memory only.
 */
import * as React from "react";

export const PLAY_SCREENS = {
  play: [
    { key: "A", name: "Matchday hub" },
    { key: "B", name: "Fixtures board" },
    { key: "0", name: "Today's app" },
  ],
  challenge: [
    { key: "A", name: "Versus" },
    { key: "B", name: "Ticket" },
    { key: "0", name: "Today's app" },
  ],
  match: [
    { key: "A", name: "Scoreboard" },
    { key: "B", name: "Match centre" },
    { key: "0", name: "Today's app" },
  ],
} as const;

export type PlayScreenKey = keyof typeof PLAY_SCREENS;
export type PlayVariantKey = "A" | "B" | "0";

type Ctx = {
  variants: Record<PlayScreenKey, PlayVariantKey>;
  setVariant: (screen: PlayScreenKey, v: PlayVariantKey) => void;
};

const PlayVariantContext = React.createContext<Ctx>({
  variants: { play: "A", challenge: "A", match: "A" },
  setVariant: () => undefined,
});

export function PlayVariantProvider({ children }: { children: React.ReactNode }) {
  const [variants, setVariants] = React.useState<Ctx["variants"]>({ play: "A", challenge: "A", match: "A" });
  const value = React.useMemo<Ctx>(
    () => ({ variants, setVariant: (screen, v) => setVariants((cur) => ({ ...cur, [screen]: v })) }),
    [variants],
  );
  return <PlayVariantContext.Provider value={value}>{children}</PlayVariantContext.Provider>;
}

export function usePlayVariant(screen: PlayScreenKey) {
  const { variants, setVariant } = React.useContext(PlayVariantContext);
  return { variant: variants[screen], setVariant: (v: PlayVariantKey) => setVariant(screen, v) };
}
