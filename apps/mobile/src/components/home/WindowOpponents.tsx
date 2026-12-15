import type * as React from "react";
import { ListRow } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Text } from "@/components/ui/text";
import type { OpponentRecommendation, TeamAvailability } from "@footconnect/shared";
import { View } from "react-native";
import { FORMAT_LABEL } from "../../lib/booking-flow";
import { reliabilityWords } from "../../lib/team-words";
import { formatWhenRange } from "../../lib/time-words";
import { SectionTitle } from "./SectionTitle";

function distanceWords(km: number): string {
  return `${km < 10 ? km.toFixed(1) : Math.round(km)} km away`;
}

/**
 * The next open window and its first three opponents, or the step that gets some.
 * `opponents` is undefined while they load; `status` covers their loading and errors.
 */
function WindowOpponents({
  window,
  opponents,
  now,
  status,
  onOpenOpponent,
  onSeeAll,
  onPublish,
}: {
  window: TeamAvailability | undefined;
  opponents: readonly OpponentRecommendation[] | undefined;
  now: Date;
  status?: React.ReactNode;
  onOpenOpponent: (opponent: OpponentRecommendation) => void;
  onSeeAll: () => void;
  onPublish: () => void;
}) {
  if (!window) {
    return (
      <View className="gap-3">
        <SectionTitle>Opponents for your window</SectionTitle>
        <ListRow title="Publish a window to get opponents" onPress={onPublish} />
      </View>
    );
  }
  return (
    <View className="gap-3">
      <SectionTitle>Opponents for your window</SectionTitle>
      <Text className="text-muted-foreground text-sm tabular-nums">
        {[formatWhenRange(window.startAt, window.endAt, now), FORMAT_LABEL[window.format]].join(" · ")}
      </Text>
      {status ?? (
        <View>
          {(opponents ?? []).length === 0 ? (
            <Text className="text-muted-foreground text-base">No opponents for this window yet.</Text>
          ) : (
            (opponents ?? []).map((opponent) => (
              <View key={opponent.availabilityId}>
                <ListRow
                  title={opponent.team.name}
                  meta={[
                    `${Math.round(opponent.team.elo)} Elo`,
                    distanceWords(opponent.distanceKm),
                    reliabilityWords(opponent.reliability).headline,
                  ]}
                  onPress={() => onOpenOpponent(opponent)}
                />
                <Separator />
              </View>
            ))
          )}
        </View>
      )}
      <Button variant="outline" className="h-auto min-h-11 w-full" onPress={onSeeAll}>
        <Text>See all</Text>
      </Button>
    </View>
  );
}

export { WindowOpponents };
