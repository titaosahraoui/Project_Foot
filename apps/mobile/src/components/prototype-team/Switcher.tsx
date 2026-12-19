/**
 * PROTOTYPE: the Team tab's switcher. ‹ and › cycle the variants; the second pill flips the card's
 * big-number slot between the position and a sample Elo. Tap the label to tuck it into a dot.
 * Dev builds only, so it can never ship.
 */
import { ChevronLeft, ChevronRight } from "lucide-react-native";
import * as React from "react";
import { Pressable, Text, View } from "react-native";
import { Icon } from "@/components/ui/icon";
import { tick } from "../prototype-shell/motion";
import { TEAM_VARIANTS, useTeamVariant } from "./variant";

const PINK = "#ff2bd6";

export function TeamSwitcher({ raised = false }: { raised?: boolean }) {
  const { variant, setVariant, slot, setSlot } = useTeamVariant();
  const [tucked, setTucked] = React.useState(false);
  if (!__DEV__) return null;
  const i = TEAM_VARIANTS.findIndex((v) => v.key === variant);
  const current = TEAM_VARIANTS[i]!;
  const go = (step: number) => {
    tick();
    setVariant(TEAM_VARIANTS[(i + step + TEAM_VARIANTS.length) % TEAM_VARIANTS.length]!.key);
  };
  const bottom = raised ? 76 : 14;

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
          backgroundColor: PINK,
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
    <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, bottom, alignItems: "center" }}>
      <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
        <View style={pill}>
          <Pressable accessibilityLabel="Previous variant" onPress={() => go(-1)} hitSlop={8} style={{ padding: 9 }}>
            <Icon as={ChevronLeft} color="#fff" size={20} />
          </Pressable>
          <Pressable accessibilityLabel="Tuck the switcher away" onPress={() => setTucked(true)} style={{ paddingHorizontal: 4, paddingVertical: 8 }}>
            <Text style={{ color: "#fff", fontWeight: "800", fontSize: 13 }}>
              {current.key} · {current.name}
            </Text>
          </Pressable>
          <Pressable accessibilityLabel="Next variant" onPress={() => go(1)} hitSlop={8} style={{ padding: 9 }}>
            <Icon as={ChevronRight} color="#fff" size={20} />
          </Pressable>
        </View>
        {variant !== "0" ? (
          <Pressable
            accessibilityLabel={`Card slot shows ${slot === "elo" ? "a sample Elo" : "the position"}. Switch`}
            onPress={() => {
              tick();
              setSlot(slot === "elo" ? "position" : "elo");
            }}
            style={[pill, { paddingHorizontal: 12, paddingVertical: 9 }]}
          >
            <Text style={{ color: "#fff", fontWeight: "800", fontSize: 13 }}>Slot: {slot === "elo" ? "Elo" : "Pos"}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const pill = {
  flexDirection: "row" as const,
  alignItems: "center" as const,
  backgroundColor: PINK,
  borderRadius: 22,
  borderWidth: 2,
  borderColor: "#fff",
  shadowColor: "#000",
  shadowOpacity: 0.5,
  shadowRadius: 10,
};
