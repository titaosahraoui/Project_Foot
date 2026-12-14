import { ListRow } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Text } from "@/components/ui/text";
import { View } from "react-native";
import type { HomeAction } from "../../lib/home-actions";
import { SectionTitle } from "./SectionTitle";

/**
 * "Needs your action": the first action as a card with the screen's one lime button,
 * the rest as rows, soonest deadline first.
 */
function ActionList({ actions, onOpen }: { actions: readonly HomeAction[]; onOpen: (action: HomeAction) => void }) {
  // The card goes to the first action the app knows. A kind it doesn't know stays a plain row.
  const first = actions.find((a) => a.target.screen !== "Notifications");
  const rest = actions.filter((a) => a !== first);
  if (actions.length === 0) return null;
  return (
    <View className="gap-3">
      <SectionTitle>Needs your action</SectionTitle>
      {first ? (
        <Card className="py-4">
          <CardContent className="gap-3 px-4">
            <View className="gap-1">
              <Text className="font-sans-semibold text-foreground text-base">{first.subject}</Text>
              {first.team ? <Text className="text-text-secondary text-sm">{first.team}</Text> : null}
              {first.due ? <Text className="text-text-secondary text-sm tabular-nums">{first.due}</Text> : null}
            </View>
            <Button className="h-auto min-h-12 w-full" onPress={() => onOpen(first)}>
              <Text>{first.verb}</Text>
            </Button>
          </CardContent>
        </Card>
      ) : null}
      {rest.map((action) => (
        <View key={action.id}>
          <ListRow
            title={action.verb}
            meta={[action.subject, action.team, action.due].filter((part): part is string => Boolean(part))}
            onPress={() => onOpen(action)}
          />
          <Separator />
        </View>
      ))}
    </View>
  );
}

export { ActionList };
