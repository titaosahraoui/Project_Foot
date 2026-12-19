/**
 * PROTOTYPE: the floating switcher. ‹ and › cycle the directions; tap the label to tuck it away
 * into a small dot (tap the dot to bring it back). Dev builds only, so it can never ship.
 */
import { ChevronLeft, ChevronRight } from "lucide-react-native";
import * as React from "react";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "@/components/ui/icon";
import { tick } from "./motion";
import { useShellVariant, VARIANTS } from "./variant";

export function PrototypeSwitcher() {
  const { variant, setVariant } = useShellVariant();
  const insets = useSafeAreaInsets();
  const [tucked, setTucked] = React.useState(false);
  if (!__DEV__) return null;
  const i = VARIANTS.findIndex((v) => v.key === variant);
  const go = (step: number) => {
    tick();
    setVariant(VARIANTS[(i + step + VARIANTS.length) % VARIANTS.length]!.key);
  };
  const current = VARIANTS[i]!;
  const bottom = insets.bottom + 96;

  if (tucked) {
    return (
      <Pressable
        accessibilityLabel={`Prototype switcher, ${current.key} ${current.name}. Show`}
        onPress={() => setTucked(false)}
        style={{
          position: "absolute",
          right: 10,
          bottom,
          width: 34,
          height: 34,
          borderRadius: 17,
          backgroundColor: "#ff2bd6",
          alignItems: "center",
          justifyContent: "center",
          borderWidth: 2,
          borderColor: "#fff",
        }}
      >
        <Text style={{ color: "#fff", fontWeight: "800", fontSize: 13 }}>{current.key}</Text>
      </Pressable>
    );
  }

  return (
    <View
      pointerEvents="box-none"
      style={{ position: "absolute", left: 0, right: 0, bottom, alignItems: "center" }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          backgroundColor: "#ff2bd6",
          borderRadius: 22,
          borderWidth: 2,
          borderColor: "#fff",
          shadowColor: "#000",
          shadowOpacity: 0.5,
          shadowRadius: 10,
        }}
      >
        <Pressable accessibilityLabel="Previous direction" onPress={() => go(-1)} hitSlop={8} style={{ padding: 9 }}>
          <Icon as={ChevronLeft} color="#fff" size={20} />
        </Pressable>
        <Pressable accessibilityLabel="Tuck the switcher away" onPress={() => setTucked(true)} style={{ paddingHorizontal: 6, paddingVertical: 8 }}>
          <Text style={{ color: "#fff", fontWeight: "800", fontSize: 13 }}>
            {current.key} · {current.name}
          </Text>
        </Pressable>
        <Pressable accessibilityLabel="Next direction" onPress={() => go(1)} hitSlop={8} style={{ padding: 9 }}>
          <Icon as={ChevronRight} color="#fff" size={20} />
        </Pressable>
      </View>
    </View>
  );
}
