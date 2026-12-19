import { Icon } from "@/components/ui/icon";
import { colors, stadium } from "@footconnect/ui";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { CircleUser, House, Trophy, Users, type LucideIcon } from "lucide-react-native";
import * as React from "react";
import { Pressable, Text, View, type LayoutChangeEvent } from "react-native";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import { FLOATING_BAR_HEIGHT, floatingBarBottom, tabFor, type TabIcon } from "../../lib/tab-bar";
import { FONT } from "../../theme/font-names";
import { Badge } from "./Badge";
import { GlassSurface } from "./glass";
import * as haptics from "./haptics";
import { useSpringValue } from "./motion";

const ICONS: Record<TabIcon, LucideIcon> = {
  house: House,
  trophy: Trophy,
  users: Users,
  "circle-user": CircleUser,
};

const PADDING = 6;

/**
 * The floating glass capsule (ADR 0006). A lime pill springs across to the selected tab, badges
 * pop when their count changes, and each switch gives a light haptic tick. It provides what the
 * stock bar gave for free: the tablist role, each tab's role and selected state, counted
 * accessible names, `tabPress` and `tabLongPress`, and the bottom inset. Tapping the current tab
 * returns it to its first screen.
 */
export function TabBar({ state, descriptors, navigation, insets }: BottomTabBarProps) {
  const [width, setWidth] = React.useState(0);
  const tabWidth = width > 0 ? (width - PADDING * 2) / state.routes.length : 0;
  const x = useSpringValue(state.index * tabWidth);
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  const press = (index: number) => {
    const route = state.routes[index]!;
    const focused = state.index === index;
    const event = navigation.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
    if (event.defaultPrevented) return;
    if (!focused) {
      haptics.tick();
      navigation.navigate(route.name, route.params);
    }
    // The current tab returns to its first screen: the stack inside it handles this on tabPress.
  };

  return (
    <View
      pointerEvents="box-none"
      style={{
        position: "absolute",
        left: 16,
        right: 16,
        bottom: floatingBarBottom(insets.bottom),
        height: FLOATING_BAR_HEIGHT,
      }}
    >
      <View
        style={{
          flex: 1,
          borderRadius: 32,
          shadowColor: stadium.shadow,
          shadowOpacity: 0.5,
          shadowRadius: 18,
          shadowOffset: { width: 0, height: 8 },
        }}
      >
        <GlassSurface radius={32} />
        <View role="tablist" onLayout={onLayout} style={{ flex: 1, flexDirection: "row", padding: PADDING }}>
          {tabWidth > 0 ? (
            <Animated.View
              aria-hidden
              style={[
                {
                  position: "absolute",
                  top: PADDING,
                  bottom: PADDING,
                  left: PADDING,
                  width: tabWidth,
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
          {state.routes.map((route, index) => {
            const tab = tabFor(route.name);
            if (!tab) return null;
            const options = descriptors[route.key]!.options;
            const focused = state.index === index;
            const tint = focused ? colors.textOnLime : colors.textSecondary;
            return (
              <Pressable
                key={route.key}
                role="tab"
                aria-selected={focused}
                accessibilityLabel={options.tabBarAccessibilityLabel ?? tab.label}
                onPress={() => press(index)}
                onLongPress={() => navigation.emit({ type: "tabLongPress", target: route.key })}
                // Larger Text can't grow the bar's labels without covering the page, so a long press
                // shows the tab in the system's large content viewer.
                accessibilityShowsLargeContentViewer
                accessibilityLargeContentTitle={tab.label}
                style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 2 }}
              >
                <View>
                  <Icon as={ICONS[tab.icon]} aria-hidden color={tint} size={22} />
                  <Badge text={options.tabBarBadge} onLime={focused} />
                </View>
                <Text
                  aria-hidden
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.3}
                  style={{ fontFamily: focused ? FONT.sansBold : FONT.sansMedium, fontSize: 10.5, color: tint }}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}
