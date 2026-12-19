import { colors } from "@footconnect/ui";
import * as React from "react";
import { Text, View } from "react-native";
import { FONT } from "../../theme/font-names";
import { Crest } from "./Crest";
import { PressBounce } from "./motion";

export interface TeamRef {
  id: string;
  name: string;
}

/**
 * A match as a card: the two Teams face to face on crests, when and where under them. It reads as
 * one item, "Team A versus Team B, when, where", and opens the match when it has `onPress`.
 */
export function MatchdayCard({
  home,
  away,
  when,
  where,
  status,
  onPress,
}: {
  home: TeamRef;
  away: TeamRef;
  when: string;
  where?: string;
  /** A StatusChip. */
  status?: React.ReactNode;
  onPress?: () => void;
}) {
  const body = (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <TeamSide team={home} />
        <Text aria-hidden style={{ fontFamily: FONT.heading, fontSize: 20, color: colors.textMuted }}>
          VS
        </Text>
        <TeamSide team={away} />
      </View>
      <View style={{ gap: 2, alignItems: "center" }}>
        <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 15, color: colors.textPrimary, textAlign: "center" }}>{when}</Text>
        {where ? <Text style={{ fontFamily: FONT.sans, fontSize: 13, color: colors.textSecondary, textAlign: "center" }}>{where}</Text> : null}
      </View>
      {status ? <View style={{ alignItems: "center" }}>{status}</View> : null}
    </>
  );
  const style = {
    borderRadius: 20,
    padding: 16,
    gap: 12,
    backgroundColor: colors.surfacePanel,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    shadowColor: "#000",
    shadowOpacity: 0.5,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 10 },
  } as const;
  const label = `${home.name} versus ${away.name}, ${when}${where ? `, ${where}` : ""}`;
  if (!onPress) {
    return (
      <View accessible accessibilityLabel={label} style={style}>
        {body}
      </View>
    );
  }
  return (
    <PressBounce role="button" accessibilityLabel={label} onPress={onPress} scaleTo={0.98} style={style}>
      {body}
    </PressBounce>
  );
}

function TeamSide({ team }: { team: TeamRef }) {
  return (
    <View style={{ flex: 1, alignItems: "center", gap: 6 }}>
      <Crest teamId={team.id} name={team.name} size={48} />
      <Text numberOfLines={2} style={{ fontFamily: FONT.sansSemibold, fontSize: 14, color: colors.textPrimary, textAlign: "center" }}>
        {team.name}
      </Text>
    </View>
  );
}
