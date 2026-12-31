import { Panel } from "@/components/stadium";
import type { Tournament } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import * as React from "react";
import { View } from "react-native";
import { standingView } from "../../lib/tournaments";
import { TeamRow } from "./TeamRow";

/** One group's table, the first two over a line because they go through. Each Team is one item. */
export function GroupTable({
  group: { group, standings },
  myTeamIds,
  teamsLeftIn,
  onOpenTeam,
}: {
  group: Tournament["groups"][number];
  myTeamIds: readonly string[];
  /** The Teams still accepted. Another in the table has withdrawn or was removed. */
  teamsLeftIn: ReadonlySet<string>;
  onOpenTeam: (teamId: string) => void;
}) {
  return (
    <Panel title={`Group ${group}`} style={{ paddingHorizontal: 10, gap: 6 }}>
      {standings.map((standing, i) => {
        const { team, points } = standing;
        const isViewer = myTeamIds.includes(team.id);
        const { place, lines, label } = standingView(standing, i, { isViewer, hasLeft: !teamsLeftIn.has(team.id) });
        return (
          <React.Fragment key={team.id}>
            {i === 2 ? <View style={{ height: 1, marginHorizontal: 10, backgroundColor: colors.borderStrong }} /> : null}
            <TeamRow
              team={team}
              isViewer={isViewer}
              label={label}
              place={place}
              points={points}
              lines={lines}
              onPress={() => onOpenTeam(team.id)}
            />
          </React.Fragment>
        );
      })}
    </Panel>
  );
}
