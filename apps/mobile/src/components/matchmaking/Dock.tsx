import { colors, stadium } from "@footconnect/ui";
import * as React from "react";
import { View } from "react-native";

/**
 * The buttons a page docks above the floating tab bar: the page's one lime action and its outline
 * buttons. The page puts it after its ScrollView, inside a root that fills the screen;
 * `ScreenLayout` already stops the page above the bar and the home indicator. Nothing renders
 * without children.
 */
export function Dock({ children }: { children: React.ReactNode }) {
  const items = React.Children.toArray(children).filter(Boolean);
  if (items.length === 0) return null;
  return (
    <View
      style={{
        gap: 10,
        paddingHorizontal: 16,
        paddingTop: 12,
        paddingBottom: 12,
        borderTopWidth: 1,
        borderTopColor: colors.borderSubtle,
        backgroundColor: stadium.barSurface,
      }}
    >
      {items}
    </View>
  );
}
