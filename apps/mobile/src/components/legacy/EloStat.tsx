import { View, StyleSheet } from "react-native";
import { colors } from "@footconnect/ui";
import { Text } from "./Text";
import { fontFamily } from "../../theme/fonts";

export interface EloStatProps {
  elo: number;
  delta?: number;
  newElo?: number;
  label?: string;
  horizontal?: boolean;
  showArrows?: boolean;
}

export function EloStat({
  elo,
  delta,
  newElo,
  label = "ELO",
  horizontal,
  showArrows = true,
}: EloStatProps) {
  if (horizontal && delta != null) {
    const computedNewElo = newElo ?? (elo + delta);
    const deltaColor =
      delta > 0 ? colors.secondaryContainer : delta < 0 ? colors.danger : colors.draw;

    return (
      <View style={styles.horizontalContainer}>
        {label ? <Text variant="labelSm" color={colors.textSecondary}>{label}: </Text> : null}
        <Text style={styles.statsText}>{elo}</Text>
        {showArrows ? (
          <>
            <Text style={styles.arrowText}> → </Text>
            <Text style={[styles.statsText, { color: deltaColor }]}>
              {delta > 0 ? `+${delta}` : `${delta}`}
            </Text>
            <Text style={styles.arrowText}> → </Text>
          </>
        ) : (
          <Text style={[styles.statsText, { color: deltaColor }]}>
            {" "}{delta > 0 ? `+${delta}` : `${delta}`}{" "}
          </Text>
        )}
        <Text style={styles.statsText}>{computedNewElo}</Text>
      </View>
    );
  }

  return (
    <View>
      {label ? <Text variant="labelSm" color={colors.textSecondary}>{label}</Text> : null}
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6, marginTop: 2 }}>
        <Text variant="statsXl">{elo}</Text>
        {delta != null && (
          <Text
            style={styles.deltaText}
            color={delta > 0 ? colors.secondaryContainer : delta < 0 ? colors.danger : colors.draw}
          >
            {delta > 0 ? `+${delta}` : `${delta}`}
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  horizontalContainer: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
  },
  statsText: {
    fontFamily: fontFamily.stats,
    fontSize: 16,
    color: colors.textPrimary,
  },
  arrowText: {
    fontFamily: fontFamily.body,
    fontSize: 14,
    color: colors.textMuted,
  },
  deltaText: {
    fontFamily: fontFamily.stats,
    fontSize: 14,
    fontWeight: "700",
  },
});
