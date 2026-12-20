import { Icon } from "@/components/ui/icon";
import { colors, stadium } from "@footconnect/ui";
import type { NativeStackHeaderProps } from "@react-navigation/native-stack";
import { Bell, ChevronLeft } from "lucide-react-native";
import * as React from "react";
import { Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { badgeText } from "../../lib/tab-badge";
import { bellAccessibilityLabel } from "../../lib/tab-bar";
import { FONT } from "../../theme/font-names";
import { GlassSurface } from "./glass";
import { Badge } from "./Badge";
import { PressBounce } from "./motion";

/** A round 44 pt button for a top bar: glass-edged, with its icon hidden from screen readers. */
export function BarButton({
  label,
  hint,
  onPress,
  children,
}: {
  label: string;
  hint?: string;
  onPress: () => void;
  children: React.ReactNode;
}) {
  return (
    <PressBounce
      role="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      onPress={onPress}
      hitSlop={4}
      style={{
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: stadium.fillSoft,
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
  return (
    <BarButton label={bellAccessibilityLabel(unread)} onPress={onPress}>
      <Icon as={Bell} aria-hidden color={colors.textPrimary} size={20} />
      <Badge text={badgeText(unread)} top={-3} right={-3} />
    </BarButton>
  );
}

/** The top bar's height under the status bar. A page that scrolls under the bar pads its top by this plus the top inset. */
export const TOP_BAR_HEIGHT = 56;

/**
 * The glass top bar: a back button when there is a page to go back to, the title, and at most one
 * action on the right. It sits in the flow above the page; a page with `headerTransparent` scrolls
 * under it. `titleContent` replaces the plain title, as Home's Team mark, Elo and Rank do; it is
 * the header for screen readers and names itself.
 */
export function TopBar({
  title,
  titleContent,
  onBack,
  action,
}: {
  title: string;
  titleContent?: React.ReactNode;
  onBack?: () => void;
  action?: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: insets.top }}>
      <GlassSurface style={{ borderLeftWidth: 0, borderRightWidth: 0, borderTopWidth: 0 }} />
      <View style={{ height: TOP_BAR_HEIGHT, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12 }}>
        {onBack ? (
          <BarButton label="Back" onPress={onBack}>
            <Icon as={ChevronLeft} aria-hidden color={colors.textPrimary} size={22} />
          </BarButton>
        ) : null}
        {titleContent ? (
          <View style={{ flex: 1, paddingLeft: onBack ? 0 : 4 }}>{titleContent}</View>
        ) : (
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
        )}
        {action}
      </View>
    </View>
  );
}

/** The `header` option for every native stack: the glass top bar with the screen's title and `headerRight`. */
export function stadiumHeader({ navigation, route, options, back }: NativeStackHeaderProps) {
  const title = typeof options.headerTitle === "string" ? options.headerTitle : (options.title ?? route.name);
  // A function title, such as Home's Team mark, Elo and Rank, replaces the plain title.
  const titleContent =
    typeof options.headerTitle === "function"
      ? options.headerTitle({ children: title, tintColor: colors.textPrimary })
      : undefined;
  return (
    <TopBar
      title={title}
      titleContent={titleContent}
      onBack={back ? () => navigation.goBack() : undefined}
      action={options.headerRight?.({ canGoBack: Boolean(back), tintColor: colors.textPrimary })}
    />
  );
}
