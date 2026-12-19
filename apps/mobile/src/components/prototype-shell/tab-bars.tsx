/**
 * PROTOTYPE: three tab bars, all drawn by the app on React Navigation's JS bottom-tab navigator (ADR 0006).
 *  A  Stadium         a floating glass capsule; the selected tab is a lime pill that springs across.
 *  B  Club hub        a docked glass bar; a lime bar on top of the selected tab slides across.
 *  C  Matchday board  a docked scoreboard tray; icon and label side by side, the selected tab raised.
 * Glass shows only where Liquid Glass exists (iOS 26+). Elsewhere a dark see-through bar stands in.
 */
import { colors } from "@footconnect/ui";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from "expo-glass-effect";
import { CircleUser, House, Trophy, Users, type LucideIcon } from "lucide-react-native";
import * as React from "react";
import { Platform, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
  ZoomIn,
} from "react-native-reanimated";
import { Icon } from "@/components/ui/icon";
import { FONT } from "../../theme/font-names";
import { tick } from "./motion";
import { FLOATING_BAR_GAP, FLOATING_BAR_HEIGHT } from "./variant";

export const TAB_META: Record<string, { icon: LucideIcon; label: string }> = {
  Home: { icon: House, label: "Home" },
  Play: { icon: Trophy, label: "Play" },
  Teams: { icon: Users, label: "Team" },
  Profile: { icon: CircleUser, label: "Profile" },
};

export function glassAvailable(): boolean {
  if (Platform.OS !== "ios") return false;
  try {
    return isLiquidGlassAvailable() && isGlassEffectAPIAvailable();
  } catch {
    return false;
  }
}

/** The glass, or a dark see-through stand-in. */
function BarSurface({ style, radius }: { style?: object; radius: number }) {
  if (glassAvailable()) {
    return (
      <GlassView
        glassEffectStyle="regular"
        colorScheme="dark"
        tintColor="rgba(10,15,10,0.35)"
        style={[StyleSheet.absoluteFill, { borderRadius: radius }, style]}
      />
    );
  }
  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        {
          borderRadius: radius,
          backgroundColor: "rgba(22,28,23,0.92)",
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: colors.borderDefault,
        },
        style,
      ]}
    />
  );
}

function useTabPress({ state, navigation }: BottomTabBarProps) {
  return (index: number) => {
    const route = state.routes[index]!;
    const focused = state.index === index;
    const event = navigation.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
    if (!focused) tick();
    if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
  };
}

function Badge({ text, onLime }: { text?: string | number; onLime?: boolean }) {
  if (text === undefined) return null;
  return (
    <Animated.View
      key={String(text)}
      entering={ZoomIn.springify().damping(9)}
      style={{
        position: "absolute",
        top: -5,
        right: -11,
        minWidth: 18,
        height: 18,
        borderRadius: 9,
        paddingHorizontal: 4,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: onLime ? colors.bgBase : colors.brand,
        borderWidth: 2,
        borderColor: onLime ? colors.brand : colors.bgBase,
      }}
    >
      <Text
        allowFontScaling={false}
        style={{ fontFamily: FONT.sansBold, fontSize: 10, color: onLime ? colors.brand : colors.textOnLime }}
      >
        {text}
      </Text>
    </Animated.View>
  );
}

function useTabWidth(count: number, padding = 0) {
  const [width, setWidth] = React.useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth((e.nativeEvent.layout.width - padding * 2) / count);
  return { width, onLayout };
}

/* ---------------------------------- A ---------------------------------- */

export function CapsuleGlassBar(props: BottomTabBarProps) {
  const { state, descriptors, insets } = props;
  const press = useTabPress(props);
  const reduce = useReducedMotion();
  const { width, onLayout } = useTabWidth(state.routes.length, 6);
  const x = useSharedValue(0);
  React.useEffect(() => {
    const to = state.index * width;
    x.value = reduce ? to : withSpring(to, { damping: 16, stiffness: 180, mass: 0.8 });
  }, [state.index, width, reduce, x]);
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  return (
    <View
      pointerEvents="box-none"
      style={{
        position: "absolute",
        left: 16,
        right: 16,
        bottom: Math.max(insets.bottom - 10, 12) + FLOATING_BAR_GAP - 8,
        height: FLOATING_BAR_HEIGHT,
      }}
    >
      <View
        style={{
          flex: 1,
          borderRadius: 32,
          shadowColor: "#000",
          shadowOpacity: 0.5,
          shadowRadius: 18,
          shadowOffset: { width: 0, height: 8 },
        }}
      >
        <BarSurface radius={32} />
        <View role="tablist" onLayout={onLayout} style={{ flex: 1, flexDirection: "row", padding: 6 }}>
          {width > 0 ? (
            <Animated.View
              style={[
                {
                  position: "absolute",
                  top: 6,
                  bottom: 6,
                  left: 6,
                  width,
                  borderRadius: 26,
                  backgroundColor: colors.brand,
                  shadowColor: colors.brand,
                  shadowOpacity: 0.45,
                  shadowRadius: 12,
                },
                pill,
              ]}
            />
          ) : null}
          {state.routes.map((route, i) => {
            const meta = TAB_META[route.name]!;
            const opts = descriptors[route.key]!.options;
            const focused = state.index === i;
            const tint = focused ? colors.textOnLime : colors.textSecondary;
            return (
              <Pressable
                key={route.key}
                role="tab"
                aria-selected={focused}
                accessibilityLabel={opts.tabBarAccessibilityLabel ?? meta.label}
                onPress={() => press(i)}
                style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 2 }}
              >
                <View>
                  <Icon as={meta.icon} aria-hidden color={tint} size={22} />
                  <Badge text={opts.tabBarBadge} onLime={focused} />
                </View>
                <Text
                  allowFontScaling={false}
                  style={{ fontFamily: focused ? FONT.sansBold : FONT.sansMedium, fontSize: 10.5, color: tint }}
                >
                  {meta.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

/* ---------------------------------- B ---------------------------------- */

export function HubBar(props: BottomTabBarProps) {
  const { state, descriptors, insets } = props;
  const press = useTabPress(props);
  const reduce = useReducedMotion();
  const { width, onLayout } = useTabWidth(state.routes.length);
  const x = useSharedValue(0);
  React.useEffect(() => {
    const to = state.index * width;
    x.value = reduce ? to : withSpring(to, { damping: 18, stiffness: 220 });
  }, [state.index, width, reduce, x]);
  const bar = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  return (
    <View style={{ paddingBottom: insets.bottom, backgroundColor: glassAvailable() ? "transparent" : colors.bgBase }}>
      <BarSurface radius={0} style={{ borderWidth: 0, borderTopWidth: StyleSheet.hairlineWidth }} />
      <View role="tablist" onLayout={onLayout} style={{ height: 58, flexDirection: "row" }}>
        {width > 0 ? (
          <Animated.View
            style={[
              { position: "absolute", top: 0, left: width * 0.25, width: width * 0.5, height: 3, borderRadius: 2 },
              { backgroundColor: colors.brand, shadowColor: colors.brand, shadowOpacity: 0.9, shadowRadius: 8 },
              bar,
            ]}
          />
        ) : null}
        {state.routes.map((route, i) => {
          const meta = TAB_META[route.name]!;
          const opts = descriptors[route.key]!.options;
          const focused = state.index === i;
          return (
            <HubTab
              key={route.key}
              focused={focused}
              meta={meta}
              badge={opts.tabBarBadge}
              label={opts.tabBarAccessibilityLabel ?? meta.label}
              onPress={() => press(i)}
            />
          );
        })}
      </View>
    </View>
  );
}

function HubTab({
  focused,
  meta,
  badge,
  label,
  onPress,
}: {
  focused: boolean;
  meta: { icon: LucideIcon; label: string };
  badge?: string | number;
  label: string;
  onPress: () => void;
}) {
  const reduce = useReducedMotion();
  const s = useSharedValue(focused ? 1.12 : 1);
  React.useEffect(() => {
    s.value = reduce ? (focused ? 1.12 : 1) : withSpring(focused ? 1.12 : 1, { damping: 10 });
  }, [focused, reduce, s]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  const tint = focused ? colors.brand : colors.textMuted;
  return (
    <Pressable
      role="tab"
      aria-selected={focused}
      accessibilityLabel={label}
      onPress={onPress}
      style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 3 }}
    >
      <Animated.View style={style}>
        <Icon as={meta.icon} aria-hidden color={tint} size={23} />
        <Badge text={badge} />
      </Animated.View>
      <Text
        allowFontScaling={false}
        style={{
          fontFamily: focused ? FONT.sansSemibold : FONT.sansMedium,
          fontSize: 10.5,
          color: focused ? colors.textPrimary : colors.textMuted,
        }}
      >
        {meta.label}
      </Text>
    </Pressable>
  );
}

/* ---------------------------------- C ---------------------------------- */

export function BoardBar(props: BottomTabBarProps) {
  const { state, descriptors, insets } = props;
  const press = useTabPress(props);
  return (
    <View
      style={{
        paddingBottom: Math.max(insets.bottom, 8),
        paddingTop: 8,
        paddingHorizontal: 8,
        backgroundColor: colors.bgSunken,
        borderTopWidth: 1,
        borderTopColor: colors.borderDefault,
      }}
    >
      <View role="tablist" style={{ flexDirection: "row", gap: 4 }}>
        {state.routes.map((route, i) => {
          const meta = TAB_META[route.name]!;
          const opts = descriptors[route.key]!.options;
          return (
            <BoardTab
              key={route.key}
              focused={state.index === i}
              meta={meta}
              badge={opts.tabBarBadge}
              label={opts.tabBarAccessibilityLabel ?? meta.label}
              onPress={() => press(i)}
            />
          );
        })}
      </View>
    </View>
  );
}

function BoardTab({
  focused,
  meta,
  badge,
  label,
  onPress,
}: {
  focused: boolean;
  meta: { icon: LucideIcon; label: string };
  badge?: string | number;
  label: string;
  onPress: () => void;
}) {
  const reduce = useReducedMotion();
  const o = useSharedValue(focused ? 1 : 0);
  React.useEffect(() => {
    o.value = reduce ? (focused ? 1 : 0) : withTiming(focused ? 1 : 0, { duration: 180 });
  }, [focused, reduce, o]);
  const raised = useAnimatedStyle(() => ({ opacity: o.value }));
  return (
    <Pressable
      role="tab"
      aria-selected={focused}
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        flex: 1,
        height: 46,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        borderRadius: 10,
      }}
    >
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          {
            borderRadius: 10,
            backgroundColor: colors.surfaceContainerHigh,
            borderWidth: 1,
            borderColor: colors.borderStrong,
            borderBottomWidth: 2,
            borderBottomColor: colors.brand,
          },
          raised,
        ]}
      />
      <View>
        <Icon as={meta.icon} aria-hidden color={focused ? colors.brand : colors.textMuted} size={19} />
        <Badge text={badge} />
      </View>
      <Text
        allowFontScaling={false}
        style={{
          fontFamily: FONT.heading,
          fontSize: 15,
          letterSpacing: 0.6,
          textTransform: "uppercase",
          color: focused ? colors.textPrimary : colors.textMuted,
        }}
      >
        {meta.label}
      </Text>
    </Pressable>
  );
}
