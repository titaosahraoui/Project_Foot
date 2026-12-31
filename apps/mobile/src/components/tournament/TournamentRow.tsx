import type { TournamentSummary } from "@footconnect/shared";
import * as React from "react";
import { datesWords, listedTerms, summaryStatus } from "../../lib/tournaments";
import { TournamentListRow } from "./TournamentListRow";

/** One tournament in Play's list: its name, dates, City, Format, Entry Fee, places and status. */
export function TournamentRow({
  tournament: t,
  viewerId,
  now,
  first,
  onPress,
}: {
  tournament: TournamentSummary;
  viewerId: string | undefined;
  now: Date;
  first?: boolean;
  onPress: () => void;
}) {
  return (
    <TournamentListRow
      name={t.name}
      dates={datesWords(t)}
      terms={listedTerms(t, viewerId)}
      status={summaryStatus(t, now)}
      hint="Opens the tournament"
      first={first}
      onPress={onPress}
    />
  );
}
