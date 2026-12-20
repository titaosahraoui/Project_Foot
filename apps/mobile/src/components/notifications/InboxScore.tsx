import { Button, Eyebrow, raisedSurface, useCountUp } from "@/components/stadium";
import { Icon } from "@/components/ui/icon";
import { colors } from "@footconnect/ui";
import { CheckCheck } from "lucide-react-native";
import * as React from "react";
import { Text, View } from "react-native";
import { inboxScore } from "../../lib/notification-center";
import { FONT } from "../../theme/font-names";

/**
 * The Inbox's scoreboard: "Unread 2 of 3", the count counting up, with an outline Mark all as read,
 * or "You're all caught up". No lime: nothing on this screen is its one primary action.
 */
export function InboxScore({
  unread,
  total,
  marking,
  onMarkAll,
}: {
  unread: number;
  total: number;
  marking: boolean;
  onMarkAll: () => void;
}) {
  const score = inboxScore(unread, total);
  const counted = useCountUp(unread) ?? unread;
  return (
    <View style={[raisedSurface, { padding: 18, gap: 14 }]}>
      <View accessible accessibilityLabel={score.label} style={{ flexDirection: "row", alignItems: "flex-end", gap: 10 }}>
        <View style={{ gap: 2 }}>
          <Eyebrow>Unread</Eyebrow>
          <Text
            allowFontScaling={false}
            style={{ fontFamily: FONT.heading, fontSize: 52, lineHeight: 54, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}
          >
            {counted}
            <Text style={{ fontSize: 26, color: colors.textMuted }}> of {total}</Text>
          </Text>
        </View>
        {score.caughtUp ? (
          <View style={{ flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 6, paddingBottom: 8 }}>
            <Icon as={CheckCheck} aria-hidden color={colors.win} size={18} />
            <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 15, color: colors.textSecondary, flexShrink: 1 }}>
              You're all caught up
            </Text>
          </View>
        ) : null}
      </View>
      {score.caughtUp ? null : (
        <Button variant="outline" label="Mark all as read" icon={CheckCheck} busy={marking} onPress={onMarkAll} />
      )}
    </View>
  );
}
