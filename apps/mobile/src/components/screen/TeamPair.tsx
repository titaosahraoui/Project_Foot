import { Text } from "@/components/ui/text";
import { View } from "react-native";

type Side = { name: string; detail?: string };

function TeamSide({ team, align }: { team: Side; align: "left" | "right" }) {
  const textAlign = align === "left" ? "text-left" : "text-right";
  return (
    <View className="flex-1 gap-1">
      <Text numberOfLines={2} className={`font-sans-semibold text-foreground text-base ${textAlign}`}>
        {team.name}
      </Text>
      {team.detail ? (
        <Text className={`text-muted-foreground text-sm tabular-nums ${textAlign}`}>{team.detail}</Text>
      ) : null}
    </View>
  );
}

/** Two Teams on either side of "v". Names wrap to two lines rather than being cut. */
function TeamPair({ home, away }: { home: Side; away: Side }) {
  return (
    <View className="flex-row items-start gap-3">
      <TeamSide team={home} align="left" />
      <Text className="text-muted-foreground text-sm">v</Text>
      <TeamSide team={away} align="right" />
    </View>
  );
}

export { TeamPair };
