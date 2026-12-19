import { Icon } from "@/components/ui/icon";
import { colors, stadium } from "@footconnect/ui";
import * as React from "react";
import { ActivityIndicator, Text, type StyleProp, type ViewStyle } from "react-native";
import { FONT } from "../../theme/font-names";
import * as haptics from "./haptics";
import { PressBounce } from "./motion";

/**
 * The one button family. `lime` is the screen's one primary action. `outline` is every other
 * action. `missing` is the grey "what's missing" button: it still opens, and says what to fix.
 * `plain` is a text link.
 */
export type ButtonVariant = "lime" | "outline" | "missing" | "plain";

type IconComponent = React.ComponentProps<typeof Icon>["as"];

const BASE: ViewStyle = {
  minHeight: 48,
  borderRadius: 14,
  paddingHorizontal: 18,
  flexDirection: "row",
  gap: 8,
  alignItems: "center",
  justifyContent: "center",
};

const SURFACE: Record<ButtonVariant, ViewStyle> = {
  lime: {
    backgroundColor: colors.brand,
    shadowColor: colors.brand,
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
  },
  outline: { backgroundColor: stadium.fillFaint, borderWidth: 1, borderColor: colors.borderStrong },
  missing: { backgroundColor: colors.surfaceContainerHigh, borderWidth: 1, borderColor: colors.borderDefault },
  plain: { backgroundColor: "transparent", minHeight: 44, paddingHorizontal: 10 },
};

const TEXT_COLOR: Record<ButtonVariant, string> = {
  lime: colors.textOnLime,
  outline: colors.textPrimary,
  missing: colors.textSecondary,
  plain: colors.textSecondary,
};

export function Button({
  label,
  onPress,
  variant = "outline",
  icon,
  busy = false,
  disabled = false,
  haptic,
  accessibilityHint,
  accessibilityLabel,
  role = "button",
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  icon?: IconComponent;
  busy?: boolean;
  disabled?: boolean;
  /** The haptic when pressed. Lime defaults to a tap; pass "none" for a lime button that fires its own on success. */
  haptic?: "tap" | "none";
  accessibilityHint?: string;
  accessibilityLabel?: string;
  role?: "button" | "link";
  style?: StyleProp<ViewStyle>;
}) {
  const off = disabled || busy;
  const fire = (haptic ?? (variant === "lime" ? "tap" : "none")) === "tap";
  const tint = TEXT_COLOR[variant];
  return (
    <PressBounce
      role={role}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: off, busy }}
      disabled={off}
      onPress={() => {
        if (fire) haptics.tap();
        onPress();
      }}
      style={[BASE, SURFACE[variant], off && variant === "lime" && { opacity: 0.6 }, style]}
    >
      {busy ? <ActivityIndicator color={tint} /> : null}
      {icon && !busy ? <Icon as={icon} aria-hidden color={tint} size={18} /> : null}
      <Text
        style={{
          fontFamily: variant === "lime" ? FONT.sansBold : FONT.sansSemibold,
          fontSize: variant === "plain" ? 15 : 16,
          color: tint,
          textAlign: "center",
          flexShrink: 1,
        }}
      >
        {label}
      </Text>
    </PressBounce>
  );
}

