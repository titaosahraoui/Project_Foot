import { Button, CountdownBar, Eyebrow, Panel } from "@/components/stadium";
import { colors } from "@footconnect/ui";
import * as React from "react";
import { Text, View } from "react-native";
import type { hostBoard } from "../../lib/tournament-hosting";
import { FONT } from "../../theme/font-names";

/** The Host's part of the page until the draw: what to do now, by when, and changing or cancelling it. */
export function HostPanel({
  board: { title, detail, countdown },
  onEdit,
  onCancel,
}: {
  board: NonNullable<ReturnType<typeof hostBoard>>;
  onEdit: () => void;
  onCancel?: () => void;
}) {
  return (
    <Panel>
      <View style={{ gap: 4 }}>
        <Eyebrow>{"You're the Host"}</Eyebrow>
        <Text accessibilityRole="header" style={{ fontFamily: FONT.heading, fontSize: 24, lineHeight: 28, textTransform: "uppercase", color: colors.textPrimary }}>
          {title}
        </Text>
        <Text style={{ fontFamily: FONT.sans, fontSize: 15, lineHeight: 21, color: colors.textSecondary }}>{detail}</Text>
      </View>
      <CountdownBar {...countdown} />
      <Button variant="outline" label="Edit the tournament" onPress={onEdit} />
      {onCancel ? <Button variant="outline" label="Cancel the tournament" onPress={onCancel} /> : null}
    </Panel>
  );
}
