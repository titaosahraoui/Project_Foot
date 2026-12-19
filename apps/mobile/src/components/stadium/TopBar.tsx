import { Icon } from "@/components/ui/icon";
import { colors } from "@footconnect/ui";
import type { NativeStackHeaderProps } from "@react-navigation/native-stack";
import { Bell, ChevronLeft } from "lucide-react-native";
import * as React from "react";
import { Text, View } from "react-native";
import Animated, { ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { badgeText } from "../../lib/tab-badge";
import { bellAccessibilityLabel } from "../../lib/tab-bar";
import { FONT } from "../../theme/font-names";
import { GlassSurface } from "./glass";
import * as haptics from "./haptics";
import { PressBounce, useReduceMotion } from "./motion";

/** A round 44 pt button for a top bar: glass-edged, with its icon hidden from screen readers. */
function BarButton({
  label,
  onPress,
  children,
}: {
  label: string;
  onPress: () => void;
  children: React.ReactNode;
}) {
  return (
    <PressBounce
      role="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={4}
      style={{
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(255,255,255,0.06)",
        borderWidth: 1,
        borderColor: colors.borderDefault,
      }}
    >
      {children}
    </PressBounce>
  );
}

/** Home's one action: the bell. Its unread count is part of its accessible name, and it pops when the count changes. */
export function BellButton({ unread, onPress }: { unread: number; onPress: () => void }) {
  const reduce = useReduceMotion();
  const count = badgeText(unread);
  return (
    <BarButton
      label={bellAccessibilityLabel(unread)}
      onPress={() => {
        haptics.tick();
        onPress();
      }}
    >
      <Icon as={Bell} aria-hidden color={colors.textPrimary} size={20} />
      {count ? (
        <Animated.View
          key={count}
          entering={reduce ? undefined : ZoomIn.springify().damping(9)}
          aria-hidden
          style={{
            position: "absolute",
            top: -3,
            right: -3,
            minWidth: 18,
            height: 18,
            borderRadius: 9,
            paddingHorizontal: 4,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: colors.brand,
            borderWidth: 2,
            borderColor: colors.bgBase,
          }}
        >
          <Text allowFontScaling={false} style={{ fontFamily: FONT.sansBold, fontSize: 10, color: colors.textOnLime }}>
            {count}
          </Text>
        </Animated.View>
      ) : null}
    </BarButton>
  );
}

/**
 * The glass top bar: a back button when there is a page to go back to, the title, and at most one
 * action on the right. It sits in the flow above the page. A screen that scrolls under it makes
 * the header transparent when its slice restyles it.
 */
export function TopBar({
  title,
  onBack,
  action,
}: {
  title: string;
  onBack?: () => void;
  action?: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: insets.top }}>
      <GlassSurface style={{ borderLeftWidth: 0, borderRightWidth: 0, borderTopWidth: 0 }} />
      <View style={{ height: 56, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12 }}>
        {onBack ? (
          <BarButton label="Back" onPress={onBack}>
            <Icon as={ChevronLeft} aria-hidden color={colors.textPrimary} size={22} />
          </BarButton>
        ) : null}
        <Text
          accessibilityRole="header"
          numberOfLines={1}
          style={{
            flex: 1,
            fontFamily: FONT.heading,
            fontSize: 24,
            letterSpacing: 0.4,
            textTransform: "uppercase",
            color: colors.textPrimary,
            paddingLeft: onBack ? 0 : 6,
          }}
        >
          {title}
        </Text>
        {action}
      </View>
    </View>
  );
}

/** The `header` option for every native stack: the glass top bar with the screen's title and `headerRight`. */
export function stadiumHeader({ navigation, route, options, back }: NativeStackHeaderProps) {
  const title = typeof options.headerTitle === "string" ? options.headerTitle : (options.title ?? route.name);
  return (
    <TopBar
      title={title}
      onBack={back ? () => navigation.goBack() : undefined}
      action={options.headerRight?.({ canGoBack: Boolean(back), tintColor: colors.textPrimary })}
    />
  );
}
