import { Panel } from "@/components/stadium";
import { Icon } from "@/components/ui/icon";
import type { MatchChallengeSummary } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { Clock, MapPin, MessageSquare, Users } from "lucide-react-native";
import * as React from "react";
import { Text, View } from "react-native";
import { FORMAT_LABEL } from "../../lib/booking-flow";
import { agreedAreaWords } from "../../lib/place-words";
import { formatWhenRange } from "../../lib/time-words";
import { FONT } from "../../theme/font-names";

function Fact({ icon, label, value }: { icon: React.ComponentProps<typeof Icon>["as"]; label: string; value: string }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
      <Icon as={icon} aria-hidden color={colors.textSecondary} size={18} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 11, letterSpacing: 1, textTransform: "uppercase", color: colors.textMuted }}>
          {label}
        </Text>
        <Text style={{ fontFamily: FONT.sansMedium, fontSize: 15, lineHeight: 21, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>{value}</Text>
      </View>
    </View>
  );
}

/** The challenge's facts, each with an icon: Kick-off, Format, the Area to book a Pitch in, and the challenger's message. */
function ChallengeFacts({ challenge, now }: { challenge: MatchChallengeSummary; now: Date }) {
  return (
    <Panel title="Facts">
      <Fact icon={Clock} label="Kick-off" value={formatWhenRange(challenge.startAt, challenge.endAt, now)} />
      <Fact icon={Users} label="Format" value={FORMAT_LABEL[challenge.format]} />
      <Fact icon={MapPin} label="Area" value={agreedAreaWords(challenge)} />
      {challenge.message ? (
        <Fact icon={MessageSquare} label={`Message from ${challenge.challengerTeam.name}`} value={`“${challenge.message}”`} />
      ) : null}
    </Panel>
  );
}

export { ChallengeFacts };
