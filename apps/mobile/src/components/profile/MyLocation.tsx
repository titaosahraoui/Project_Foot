import { Button, raisedSurface } from "@/components/stadium";
import { Icon } from "@/components/ui/icon";
import type { City, Coordinates } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { LocateFixed, LocateOff, MapPin, Settings } from "lucide-react-native";
import * as React from "react";
import { AccessibilityInfo, Linking, Platform, Text, View } from "react-native";
import { locationView, type LocationView } from "../../lib/my-location";
import { useMyLocation } from "../../lib/use-my-location";
import { isAwayFromCities } from "../../lib/where-you-play";
import { FONT } from "../../theme/font-names";

const ACTION: Record<LocationView["action"], string> = {
  use: "Use my location",
  update: "Update",
  retry: "Try again",
  settings: "Open settings",
};

/**
 * "Use my location": what it does, or how it went, then its button, and Remove while there is a
 * location. The phone's prompt comes only from the button. It is optional everywhere, so nothing
 * here stops the Player from saving. It never shows a coordinate.
 */
export function MyLocation({
  position,
  unsaved,
  cities,
  onChange,
}: {
  position: Coordinates | null;
  /** The position was found or removed since the last save. */
  unsaved: boolean;
  cities: readonly City[];
  onChange: (position: Coordinates | null) => void;
}) {
  const { status, find, reset } = useMyLocation(onChange);
  const view = locationView({ status, on: position !== null, unsaved, away: isAwayFromCities(position, cities), cities });

  // Android reads the live region. iOS is told when the state changes, not when it first shows.
  const said = React.useRef(view.title);
  React.useEffect(() => {
    if (said.current === view.title) return;
    said.current = view.title;
    if (Platform.OS === "ios") {
      AccessibilityInfo.announceForAccessibilityWithOptions(`${view.title}. ${view.detail}`, { queue: true });
    }
  }, [view.title, view.detail]);

  const act = () => {
    if (view.action === "settings") void Linking.openSettings().catch(() => undefined);
    else void find();
  };

  return (
    <View style={[raisedSurface, { padding: 16, gap: 14 }]}>
      <View accessible accessibilityLiveRegion="polite" collapsable={false} style={{ flexDirection: "row", gap: 12 }}>
        <Icon
          as={status !== "idle" && status !== "finding" ? LocateOff : position ? LocateFixed : MapPin}
          aria-hidden
          color={colors.textPrimary}
          size={20}
        />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 16, color: colors.textPrimary }}>{view.title}</Text>
          <Text style={{ fontFamily: FONT.sans, fontSize: 14, lineHeight: 20, color: colors.textSecondary }}>{view.detail}</Text>
        </View>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Button
          label={ACTION[view.action]}
          accessibilityLabel={view.action === "update" ? "Update my location" : undefined}
          icon={view.action === "settings" ? Settings : LocateFixed}
          busy={view.busy}
          onPress={act}
          style={{ flexGrow: 1 }}
        />
        {view.canRemove ? (
          <Button
            label="Remove"
            accessibilityLabel="Remove my location"
            disabled={view.busy}
            onPress={() => {
              reset();
              onChange(null);
            }}
            style={{ flexGrow: 1 }}
          />
        ) : null}
      </View>
    </View>
  );
}
