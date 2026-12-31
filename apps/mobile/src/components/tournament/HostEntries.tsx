import { ScreenState } from "@/components/screen";
import { Panel } from "@/components/stadium";
import { tournamentActions, type PlayerTournament, type TournamentEntry } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import * as React from "react";
import { Text, View } from "react-native";
import { FONT } from "../../theme/font-names";
import { SectionHeading } from "../home";
import { HostEntryRow } from "./HostEntryRow";

/** A list of Teams on their Host's page, with the buttons the Host has for each. */
export function HostEntries({
  title,
  caption,
  entries,
  onRetry,
  tournament,
  canAccept = false,
  onOpenTeam,
  onRemove,
}: {
  title: string;
  caption: string;
  /** Null when they couldn't be loaded, undefined while they are. */
  entries: readonly TournamentEntry[] | null | undefined;
  onRetry: () => void;
  tournament: PlayerTournament;
  canAccept?: boolean;
  onOpenTeam: (teamId: string) => void;
  onRemove?: (entryId: string) => void;
}) {
  const actions = tournamentActions(tournament, tournament.hostId);
  const remove = actions.has("removeTeams") ? onRemove : undefined;
  return (
    <View style={{ gap: 12 }}>
      <SectionHeading count={entries?.length}>{title}</SectionHeading>
      <Text style={{ fontFamily: FONT.sans, fontSize: 14, lineHeight: 20, color: colors.textSecondary }}>{caption}</Text>
      {entries === undefined ? (
        <ScreenState state="loading" />
      ) : entries === null ? (
        <ScreenState state="error" onRetry={onRetry} />
      ) : entries.length > 0 ? (
        <Panel style={{ paddingVertical: 4, gap: 0 }}>
          {entries.map((entry, i) => (
            <HostEntryRow
              key={entry.id}
              tournament={tournament}
              entry={entry}
              actions={actions}
              canAccept={canAccept}
              first={i === 0}
              onOpenTeam={() => onOpenTeam(entry.team.id)}
              onRemove={remove && entry.state === "ACCEPTED" ? () => remove(entry.id) : undefined}
            />
          ))}
        </Panel>
      ) : null}
    </View>
  );
}
