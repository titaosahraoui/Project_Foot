import { colors, stadium } from "@footconnect/ui";
import type { ViewStyle } from "react-native";

/** The raised surface under a form, a scoreboard or a matchday card: a panel with depth. */
export const raisedSurface: ViewStyle = {
  borderRadius: 20,
  backgroundColor: colors.surfacePanel,
  borderWidth: 1,
  borderColor: colors.borderDefault,
  shadowColor: stadium.shadow,
  shadowOpacity: 0.5,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 10 },
};
