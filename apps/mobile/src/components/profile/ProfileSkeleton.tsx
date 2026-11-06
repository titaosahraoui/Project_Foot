import { StyleSheet, View } from "react-native";
import { colors, radii, spacing } from "@footconnect/ui";
import { Card, Text } from "../ui";

function Bar({ width, height = 14 }: { width: `${number}%`; height?: number }) {
  return <View style={[styles.bar, { width, height }]} />;
}

/** Placeholder cards with a line of copy, shown while the Profile loads. */
export function ProfileSkeleton({ message = "Loading your profile…" }: { message?: string }) {
  return (
    <View style={styles.wrap} accessibilityRole="progressbar" accessibilityLabel={message}>
      <View style={styles.header}>
        <View style={styles.avatar} />
        <View style={styles.flex}>
          <Bar width="60%" height={20} />
          <Bar width="40%" />
        </View>
      </View>
      <Card>
        <Bar width="30%" />
        <Bar width="70%" />
        <Bar width="50%" />
      </Card>
      <Text variant="caption" color={colors.textSecondary} style={styles.copy}>
        {message}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { padding: spacing.gutter, gap: spacing.sm, alignSelf: "stretch" },
  header: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  flex: { flex: 1, gap: spacing.xs },
  avatar: { width: 72, height: 72, borderRadius: radii.pill, backgroundColor: colors.surface3 },
  bar: { borderRadius: radii.sm, backgroundColor: colors.surface3, marginVertical: 4 },
  copy: { textAlign: "center" },
});
