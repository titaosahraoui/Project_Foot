import { stadium } from "@footconnect/ui";
import * as React from "react";
import { View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { encode } from "uqr";

/** The light edge cameras need around a QR code, in squares. */
const EDGE = 4;

/** A text as a QR code, at most `maxSize` wide. Dark on white with a white edge, so cameras read it in the dark theme. */
export function QrCode({ text, label, maxSize = 184 }: { text: string; label: string; maxSize?: number }) {
  const { squares, path } = React.useMemo(() => {
    const { size, data } = encode(text, { ecc: "M", border: EDGE });
    const dark = data.flatMap((row, y) => row.flatMap((isDark, x) => (isDark ? [`M${x} ${y}h1v1h-1z`] : [])));
    return { squares: size, path: dark.join("") };
  }, [text]);
  // Whole points per square, so every edge is sharp.
  const size = squares * Math.max(1, Math.floor(maxSize / squares));
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      style={{ width: size, height: size, borderRadius: 12, overflow: "hidden", backgroundColor: stadium.qrLight }}
    >
      <Svg width={size} height={size} viewBox={`0 0 ${squares} ${squares}`}>
        <Path d={path} fill={stadium.qrDark} />
      </Svg>
    </View>
  );
}
