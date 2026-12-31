import { Fact } from "@/components/screen";
import { Panel } from "@/components/stadium";
import { CITIES, type PlayerTournament } from "@footconnect/shared";
import { Banknote, CalendarDays, Clock, HandCoins, MapPin, MessageSquare, Trophy, UserRound, Users } from "lucide-react-native";
import * as React from "react";
import { matchPlaceWords } from "../../lib/match-page";
import { formatWhen } from "../../lib/time-words";
import { priceWords } from "../../lib/tournament-hosting";
import { collectsWords, datesWords, entryFeeWords, termsWords, tournamentDates, type TournamentPhase } from "../../lib/tournaments";

/** What a Player needs to know: dates, Format, Entry Fee, prize, Host and Pitches. */
export function TournamentFacts({ tournament: t, phase, now }: { tournament: PlayerTournament; phase: TournamentPhase; now: Date }) {
  const city = CITIES[t.city].name;
  return (
    <Panel title="Facts">
      <Fact icon={CalendarDays} label="Dates" value={datesWords(tournamentDates(t.matches))} />
      {phase === "open" ? (
        <Fact
          icon={Clock}
          label="Entries close"
          value={formatWhen(t.closesAt, now)}
          detail={`Only Teams whose Home city is ${city} can enter.`}
        />
      ) : null}
      <Fact icon={Users} label="Format" value={termsWords(t)} />
      <Fact
        icon={Banknote}
        label="Entry Fee"
        value={t.entryFeeAmountMinor > 0 ? `${entryFeeWords(t.entryFeeAmountMinor)} for each Team` : "Free"}
      />
      {/* Only the Host is sent the Price. */}
      {t.price ? (
        <Fact icon={HandCoins} label="Price" value={priceWords(t.price)} detail="You pay it to the Pitch Owner, whatever Teams enter. They mark it as paid." />
      ) : null}
      <Fact icon={Trophy} label="Prize" value={t.prize} />
      <Fact icon={UserRound} label="Host" value={t.host.displayName} detail={collectsWords(t)} />
      {t.note ? <Fact icon={MessageSquare} label="Note from the Host" value={`“${t.note}”`} /> : null}
      {t.pitches.map((pitch) => (
        <Fact key={pitch.id} icon={MapPin} label="Pitch" value={matchPlaceWords(pitch)} detail={city} />
      ))}
    </Panel>
  );
}
