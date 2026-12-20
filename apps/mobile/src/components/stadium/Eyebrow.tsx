import { colors } from "@footconnect/ui";
import { Text } from "react-native";
import { FONT } from "../../theme/font-names";

/** The small capital label over a big number or a block: "TEAM ELO", "WHY IT FITS YOUR WINDOW". */
export function Eyebrow({ children }: { children: string }) {
  return (
    <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 11, letterSpacing: 1.1, textTransform: "uppercase", color: colors.textMuted }}>
      {children}
    </Text>
  );
}
