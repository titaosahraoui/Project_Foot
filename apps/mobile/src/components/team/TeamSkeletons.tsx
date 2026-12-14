import { StyleSheet, View } from "react-native";
import { colors, radii, spacing } from "@footconnect/ui";
import { Card, SkeletonBar, Text } from "../legacy";

function Copy({ message }: { message: string }) {
  return (
    <Text variant="caption" color={colors.textSecondary} style={styles.copy}>
      {message}
    </Text>
  );
}

/** Placeholder team cards shown while the Team list loads. */
export function TeamListSkeleton({ message = "Loading your teams…" }: { message?: string }) {
  return (
    <View style={styles.list} accessibilityRole="progressbar" accessibilityLabel={message}>
      {[0, 1].map((i) => (
        <Card key={i} style={styles.row}>
          <View style={styles.logo} />
          <View style={styles.flex}>
            <SkeletonBar width="60%" height={18} />
            <SkeletonBar width="40%" />
            <SkeletonBar width="50%" />
          </View>
        </Card>
      ))}
      <Copy message={message} />
    </View>
  );
}

/** Placeholder header, tabs and roster shown while Team detail loads. */
export function TeamDetailSkeleton({ message = "Loading team…" }: { message?: string }) {
  return (
    <View style={styles.detail} accessibilityRole="progressbar" accessibilityLabel={message}>
      <Card>
        <SkeletonBar width="70%" height={24} />
        <SkeletonBar width="45%" />
        <SkeletonBar width="55%" height={40} />
      </Card>
      <SkeletonBar width="100%" height={44} />
      <Card style={styles.roster}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={styles.row}>
            <View style={styles.avatar} />
            <View style={styles.flex}>
              <SkeletonBar width="50%" />
              <SkeletonBar width="30%" />
            </View>
          </View>
        ))}
      </Card>
      <Copy message={message} />
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
  detail: { padding: spacing.gutter, gap: spacing.sm },
  roster: { gap: spacing.sm },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  flex: { flex: 1 },
  logo: { width: 48, height: 48, borderRadius: radii.pill, backgroundColor: colors.surface3 },
  avatar: { width: 40, height: 40, borderRadius: radii.pill, backgroundColor: colors.surface3 },
  copy: { textAlign: "center" },
});
