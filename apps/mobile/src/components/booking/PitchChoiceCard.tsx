import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";
import type { Pitch } from "@footconnect/shared";
import { Image, Pressable, View } from "react-native";
import { FORMAT_LABEL } from "../../lib/booking-flow";
import { formatPitchSurface } from "../../lib/format-pitch";
import { formatDzd } from "../../lib/money";

/**
 * A Pitch in Step 1, and one tap target: its photo, name and address, the distance, the
 * Supported Formats and ground, and its From price. A Pitch with no fitting Game Option is
 * disabled and says why.
 */
function PitchChoiceCard({
  pitch,
  distance,
  fromPriceMinor,
  disabledReason,
  onPress,
}: {
  pitch: Pitch;
  distance?: string;
  fromPriceMinor?: number;
  disabledReason?: string;
  onPress: () => void;
}) {
  const disabled = disabledReason !== undefined;
  const photo = pitch.photos[0];
  const details = [
    pitch.supportedFormats.map((f) => FORMAT_LABEL[f]).join(", "),
    formatPitchSurface(pitch.surface),
  ].filter(Boolean);
  const price =
    fromPriceMinor !== undefined
      ? `From ${formatDzd(fromPriceMinor)}`
      : undefined;
  const label = [
    pitch.name,
    pitch.address,
    distance,
    ...details,
    price ?? disabledReason,
  ]
    .filter((part): part is string => Boolean(part))
    .join(", ");

  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      aria-disabled={disabled}
      className={cn(
        "bg-card border-border overflow-hidden rounded-xl border",
        disabled ? "opacity-50" : "active:opacity-70",
      )}
    >
      {photo ? (
        <Image
          source={{ uri: photo }}
          accessibilityIgnoresInvertColors
          style={{ width: "100%", aspectRatio: 16 / 9 }}
        />
      ) : null}
      <View className="gap-1 p-4">
        <Text
          numberOfLines={2}
          className="font-sans-semibold text-foreground text-base"
        >
          {pitch.name}
        </Text>
        <Text className="text-text-secondary text-sm">
          {[pitch.address, distance].filter(Boolean).join(" · ")}
        </Text>
        <Text className="text-text-secondary text-sm">
          {details.join(" · ")}
        </Text>
        {price ? (
          <Text className="font-sans-semibold text-foreground pt-1 text-base tabular-nums">
            {price}
          </Text>
        ) : null}
        {disabledReason ? (
          <Text className="text-text-secondary pt-1 text-sm">
            {disabledReason}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

export { PitchChoiceCard };
