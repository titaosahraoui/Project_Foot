import { Separator } from "@/components/ui/separator";
import { Text } from "@/components/ui/text";
import type { MatchLineupSnapshot } from "@footconnect/shared";
import * as React from "react";
import { View } from "react-native";

/** One Team's lineup as rows: the Player, then their position. */
function LineupRows({
  teamName,
  snapshot,
}: {
  teamName: string;
  snapshot: MatchLineupSnapshot | null;
}) {
  return (
    <View className="gap-1">
      <Text className="font-sans-semibold text-foreground text-base">{teamName}</Text>
      {snapshot && snapshot.players.length > 0 ? (
        [...snapshot.players]
          .sort((a, b) => a.sortOrder - b.sortOrder)
          .map((player, i) => {
            const meta = player.positionCode;
            return (
              <React.Fragment key={player.id}>
                {i > 0 ? <Separator /> : null}
                <View
                  accessible
                  accessibilityLabel={`${player.displayName}, ${meta}`}
                  className="min-h-14 justify-center gap-0.5 py-2"
                >
                  <Text className="text-foreground text-base">{player.displayName}</Text>
                  <Text className="text-text-secondary text-sm">{meta}</Text>
                </View>
              </React.Fragment>
            );
          })
      ) : (
        <Text className="text-text-secondary py-2 text-base">No lineup yet.</Text>
      )}
    </View>
  );
}

export { LineupRows };
