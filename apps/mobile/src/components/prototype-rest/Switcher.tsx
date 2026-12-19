/**
 * PROTOTYPE: the switcher for the Booking flow, Notifications, Profile, the Leaderboard and sign-in. ‹ and › cycle that
 * screen's variants; tap the label to tuck it into a dot. It floats low on the right, above the
 * docked lime button, so it never covers a top bar or a tab strip. Dev builds only, so it can never ship.
 */
import { ChevronLeft, ChevronRight } from "lucide-react-native";
import * as React from "react";
import { Pressable, Text, View } from "react-native";
import { Icon } from "@/components/ui/icon";
import { tick } from "../prototype-shell/motion";
import { REST_SCREENS, useRestVariant, type RestScreenKey } from "./variant";

const PINK = "#ff2bd6";

export function RestSwitcher({ screen, y = 150 }: { screen: RestScreenKey; y?: number }) {
  const { variant, setVariant } = useRestVariant(screen);
  const [tucked, setTucked] = React.useState(false);
  if (!__DEV__) return null;
  const list = REST_SCREENS[screen];
  const i = Math.max(0, list.findIndex((v) => v.key === variant));
  const current = list[i]!;
  const go = (step: number) => {
    tick();
    setVariant(list[(i + step + list.length) % list.length]!.key);
  };


  if (tucked) {
    return (
      <Pressable
        accessibilityLabel={`Prototype switcher, ${current.key} ${current.name}. Show`}
        onPress={() => setTucked(false)}
        style={{
          position: "absolute",
          right: 10,
          bottom: y,
          width: 30,
          height: 30,
          borderRadius: 15,
          backgroundColor: PINK,
          alignItems: "center",
          justifyContent: "center",
          borderWidth: 2,
          borderColor: "#fff",
          zIndex: 50,
        }}
      >
        <Text style={{ color: "#fff", fontWeight: "800", fontSize: 12 }}>{current.key}</Text>
      </Pressable>
    );
  }

  return (
    <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, bottom: y, alignItems: "center", zIndex: 50 }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          backgroundColor: PINK,
          borderRadius: 20,
          borderWidth: 2,
          borderColor: "#fff",
          shadowColor: "#000",
          shadowOpacity: 0.5,
          shadowRadius: 10,
        }}
      >
        <Pressable accessibilityLabel="Previous variant" onPress={() => go(-1)} hitSlop={8} style={{ padding: 7 }}>
          <Icon as={ChevronLeft} color="#fff" size={18} />
        </Pressable>
        <Pressable accessibilityLabel="Tuck the switcher away" onPress={() => setTucked(true)} style={{ paddingHorizontal: 4, paddingVertical: 6 }}>
          <Text style={{ color: "#fff", fontWeight: "800", fontSize: 12 }}>
            {screen} {current.key} · {current.name}
          </Text>
        </Pressable>
        <Pressable accessibilityLabel="Next variant" onPress={() => go(1)} hitSlop={8} style={{ padding: 7 }}>
          <Icon as={ChevronRight} color="#fff" size={18} />
        </Pressable>
      </View>
    </View>
  );
}
