/** PROTOTYPE: small parts the three Home directions share. Throwaway. */
import { colors } from "@footconnect/ui";
import { GlassView } from "expo-glass-effect";
import { Bell } from "lucide-react-native";
import * as React from "react";
import { StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import Animated, { ZoomIn } from "react-native-reanimated";
import { Icon } from "@/components/ui/icon";
import { FONT } from "../../theme/font-names";
import { PressBounce } from "./motion";
import { glassAvailable } from "./tab-bars";

/** The bell, Home's one header action. Its unread count is read with it. */
export function BellButton({ unread, onPress, glass = false }: { unread: number; onPress: () => void; glass?: boolean }) {
  const label = unread > 0 ? `Notifications, ${unread > 99 ? "99+" : unread} unread` : "Notifications";
  return (
    <PressBounce
      haptic
      role="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" }}
    >
      {glass && glassAvailable() ? (
        <GlassView glassEffectStyle="regular" colorScheme="dark" isInteractive style={[StyleSheet.absoluteFill, { borderRadius: 22 }]} />
      ) : (
        <View
          style={[
            StyleSheet.absoluteFill,
            { borderRadius: 22, backgroundColor: colors.surfaceContainerHigh, borderWidth: 1, borderColor: colors.borderDefault },
          ]}
        />
      )}
      <View>
        <Icon as={Bell} aria-hidden color={colors.textPrimary} size={20} />
      </View>
      {unread > 0 ? (
        <Animated.View
          key={unread}
          entering={ZoomIn.springify().damping(9)}
          style={{
            position: "absolute",
            top: 4,
            right: 3,
            minWidth: 17,
            height: 17,
            borderRadius: 9,
            paddingHorizontal: 4,
            backgroundColor: colors.brand,
            alignItems: "center",
            justifyContent: "center",
            borderWidth: 2,
            borderColor: colors.bgBase,
          }}
        >
          <Text allowFontScaling={false} style={{ fontFamily: FONT.sansBold, fontSize: 9.5, color: colors.textOnLime }}>
            {unread > 99 ? "99+" : unread}
          </Text>
        </Animated.View>
      ) : null}
    </PressBounce>
  );
}

/** A big Barlow number with its unit, in the desktop's scoreboard style. */
export function BigNumber({
  value,
  unit,
  size = 44,
  color = colors.textPrimary,
  style,
}: {
  value: string;
  unit?: string;
  size?: number;
  color?: string;
  style?: StyleProp<TextStyle>;
}) {
  return (
    <Text style={[{ fontFamily: FONT.heading, fontSize: size, lineHeight: size * 1.02, color, fontVariant: ["tabular-nums"] }, style]}>
      {value}
      {unit ? (
        <Text style={{ fontFamily: FONT.sansSemibold, fontSize: Math.max(11, size * 0.3), color: colors.textSecondary }}> {unit}</Text>
      ) : null}
    </Text>
  );
}

/** A small uppercase label over a number or a panel. */
export function Eyebrow({ children, style }: { children: string; style?: StyleProp<TextStyle> }) {
  return (
    <Text
      style={[
        { fontFamily: FONT.sansSemibold, fontSize: 11, letterSpacing: 1.1, textTransform: "uppercase", color: colors.textMuted },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

/** A titled panel, like the desktop's. The title is a header for screen readers. */
export function Panel({
  title,
  count,
  trailing,
  children,
  style,
  depth = true,
}: {
  title: string;
  count?: number;
  trailing?: React.ReactNode;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  depth?: boolean;
}) {
  return (
    <View
      style={[
        {
          borderRadius: 18,
          backgroundColor: colors.surfacePanel,
          borderWidth: 1,
          borderColor: colors.borderDefault,
          overflow: "hidden",
        },
        depth && { shadowColor: "#000", shadowOpacity: 0.55, shadowRadius: 16, shadowOffset: { width: 0, height: 10 } },
        style,
      ]}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          paddingHorizontal: 16,
          paddingTop: 14,
          paddingBottom: 10,
        }}
      >
        <Text accessibilityRole="header" style={{ flexShrink: 1, fontFamily: FONT.heading, fontSize: 20, letterSpacing: 0.4, color: colors.textPrimary, textTransform: "uppercase" }}>
          {title}
        </Text>
        {count !== undefined ? (
          <View style={{ paddingHorizontal: 7, height: 20, borderRadius: 10, justifyContent: "center", backgroundColor: colors.surfaceContainerHighest }}>
            <Text style={{ fontFamily: FONT.sansBold, fontSize: 11, color: colors.textPrimary }}>{count}</Text>
          </View>
        ) : null}
        <View style={{ flex: 1 }} />
        {trailing}
      </View>
      {children}
    </View>
  );
}

/** The lime button: the screen's one primary action. */
export function LimeButton({ label, onPress, style }: { label: string; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <PressBounce
      haptic
      role="button"
      onPress={onPress}
      style={[
        {
          minHeight: 48,
          borderRadius: 14,
          paddingHorizontal: 18,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: colors.brand,
          shadowColor: colors.brand,
          shadowOpacity: 0.35,
          shadowRadius: 14,
          shadowOffset: { width: 0, height: 4 },
        },
        style,
      ]}
    >
      <Text style={{ fontFamily: FONT.sansBold, fontSize: 16, color: colors.textOnLime, textAlign: "center" }}>{label}</Text>
    </PressBounce>
  );
}

/** An outline button: everything that isn't the one primary action. */
export function GhostButton({
  label,
  onPress,
  icon,
  style,
}: {
  label: string;
  onPress: () => void;
  icon?: React.ComponentProps<typeof Icon>["as"];
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <PressBounce
      role="button"
      onPress={onPress}
      style={[
        {
          minHeight: 44,
          borderRadius: 12,
          paddingHorizontal: 14,
          flexDirection: "row",
          gap: 6,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "rgba(255,255,255,0.04)",
          borderWidth: 1,
          borderColor: colors.borderStrong,
        },
        style,
      ]}
    >
      {icon ? <Icon as={icon} aria-hidden color={colors.textPrimary} size={17} /> : null}
      <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 15, color: colors.textPrimary }}>{label}</Text>
    </PressBounce>
  );
}

/** "+12" in green or "−8" in red, always with its sign so colour is never the only cue. */
export function Delta({ value, size = 13 }: { value: number; size?: number }) {
  const up = value > 0;
  const color = value === 0 ? colors.textSecondary : up ? colors.win : colors.loss;
  return (
    <Text style={{ fontFamily: FONT.sansBold, fontSize: size, color, fontVariant: ["tabular-nums"] }}>
      {value > 0 ? "▲ +" : value < 0 ? "▼ −" : "± "}
      {Math.abs(value)}
    </Text>
  );
}

/** The W/D/L of the last few verified matches, as letters on tiles: the letter carries it, not the colour. */
export function FormStrip({ results }: { results: ("W" | "D" | "L")[] }) {
  const bg = { W: colors.winBg, D: colors.drawBg, L: colors.lossBg };
  const fg = { W: colors.win, D: colors.draw, L: colors.loss };
  const words = { W: "win", D: "draw", L: "loss" };
  return (
    <View
      accessible
      accessibilityLabel={`Last ${results.length}: ${results.map((r) => words[r]).join(", ")}`}
      style={{ flexDirection: "row", gap: 4 }}
    >
      {results.map((r, i) => (
        <View key={i} style={{ width: 22, height: 22, borderRadius: 6, backgroundColor: bg[r], alignItems: "center", justifyContent: "center" }}>
          <Text style={{ fontFamily: FONT.heading, fontSize: 14, color: fg[r] }}>{r}</Text>
        </View>
      ))}
    </View>
  );
}

export function resultLetter(actualScore: number | string): "W" | "D" | "L" {
  const s = Number(actualScore);
  return s >= 1 ? "W" : s <= 0 ? "L" : "D";
}
