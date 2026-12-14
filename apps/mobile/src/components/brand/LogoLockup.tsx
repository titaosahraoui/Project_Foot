import { View } from "react-native";
import { Text } from "@/components/ui/text";
import { Logo } from "./Logo";

/** The mark and the "FootConnect" wordmark. The wordmark is hidden from screen readers, so the name is read once, by the mark. */
export function LogoLockup({ size = 48 }: { size?: number }) {
  return (
    <View className="flex-row items-center gap-3">
      <Logo size={size} />
      <Text
        aria-hidden
        importantForAccessibility="no"
        className="font-heading text-foreground"
        style={{ fontSize: Math.round(size * 0.6) }}
      >
        FootConnect
      </Text>
    </View>
  );
}
