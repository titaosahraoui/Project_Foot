/**
 * PROTOTYPE (map #250, ticket #259). Which layout is showing, shared by the app's real parts:
 * PlayerCard, StandingBoard and YourStanding ask `usePlaces()` and draw A, B, C or today's.
 */
import { DIVISIONS, divisionName, type DivisionLevel } from "@footconnect/shared";
import * as React from "react";
import { Platform } from "react-native";

export type PlaceKey = "A" | "B" | "C" | "0";
export const PLACES: { key: PlaceKey; name: string; idea: string }[] = [
  { key: "A", name: "Beside the number", idea: "Full badge on Profile, Home and Your standing. The ladder is a sheet." },
  { key: "B", name: "Ladder on the card", idea: "All six badges in a strip, yours big. No extra page." },
  { key: "C", name: "One big moment", idea: "A hero on Profile only. Small elsewhere. The ladder is a page to climb." },
  { key: "0", name: "Small everywhere", idea: "The new badge at today's sizes, for comparison." },
];

/** A Player's or a Team's place on the ladder. `level` is null during Placement or while Unranked. */
export interface Standing {
  who: "player" | "team";
  name?: string;
  elo: number | null;
  level: DivisionLevel | null;
  /** Rated matches so far, of the 4 that Placement takes. */
  placement?: number;
}

export const query = Platform.OS === "web" && typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;

type Ctx = {
  place: PlaceKey;
  setPlace: (p: PlaceKey) => void;
  french: boolean;
  setFrench: (f: boolean) => void;
  ladder: Standing | null;
  openLadder: (s: Standing | null) => void;
};
const PlacesContext = React.createContext<Ctx>(null as unknown as Ctx);
export const usePlaces = () => React.useContext(PlacesContext);

export function PlacesProvider({ children }: { children: React.ReactNode }) {
  const [place, setPlace] = React.useState<PlaceKey>((query?.get("v") as PlaceKey | null) ?? "A");
  const [french, setFrench] = React.useState(Boolean(query?.get("fr")));
  const [ladder, openLadder] = React.useState<Standing | null>(null);
  const value = React.useMemo(() => ({ place, setPlace, french, setFrench, ladder, openLadder }), [place, french, ladder]);
  return <PlacesContext.Provider value={value}>{children}</PlacesContext.Provider>;
}

// ------------------------------------------------------------------ words

const FR = ["Fer", "Bronze", "Argent", "Or", "Platine", "Diamant"];
export const nameOf = (level: DivisionLevel, french: boolean) => (french ? FR[level - 1]! : divisionName(level));

export function rangeOf(level: DivisionLevel, french: boolean): string {
  const from = DIVISIONS[level - 1]!.from;
  const next = DIVISIONS[level]?.from;
  if (from === null) return french ? `Moins de ${next} Elo` : `Below ${next} Elo`;
  if (!next) return french ? `${from} Elo et plus` : `${from} Elo and up`;
  return french ? `${from} à ${next - 1} Elo` : `${from} to ${next - 1} Elo`;
}

/** How far the next Division is: the words, and 0 to 1 through this one. Null ratio at the top. */
export function toNext(s: Standing, french: boolean): { words: string; ratio: number | null } {
  if (s.level === null || s.elo === null) return { words: "", ratio: null };
  const next = DIVISIONS[s.level]?.from;
  if (!next) return { words: french ? "La plus haute Division" : "The top Division", ratio: null };
  const from = DIVISIONS[s.level - 1]!.from ?? next - 100;
  const left = next - s.elo;
  const to = nameOf((s.level + 1) as DivisionLevel, french);
  return {
    words: french ? `Encore ${left} Elo avant ${to}` : `${left} Elo to ${to}`,
    ratio: Math.max(0, Math.min(1, (s.elo - from) / (next - from))),
  };
}

/** The two lines beside an empty ball. */
export function emptyWords(s: Standing, french: boolean): { title: string; line: string } {
  if (s.who === "team") {
    return french
      ? { title: "Non classée", line: "Première Division après un match vérifié" }
      : { title: "Unranked", line: "First Division after one verified match" };
  }
  const left = 4 - (s.placement ?? 0);
  return french
    ? { title: "Placement", line: `Encore ${left} match${left > 1 ? "s" : ""} avant ta première Division` }
    : { title: "Placement", line: `${left} more match${left > 1 ? "es" : ""} to your first Division` };
}

export function spoken(s: Standing, french: boolean): string {
  const subject = s.who === "team" ? "Team Elo" : "Player Elo";
  if (s.level === null) {
    const w = emptyWords(s, french);
    return `${subject}. ${w.title}${s.who === "player" ? ` ${s.placement ?? 0} of 4` : ""}. ${w.line}`;
  }
  return `${subject} ${s.elo}, ${nameOf(s.level, french)} Division. ${toNext(s, french).words}`;
}
