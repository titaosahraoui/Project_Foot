import { colors } from "@footconnect/ui";
import * as React from "react";
import { Text, View } from "react-native";
import { bookingStepMeter, type BookingStep } from "../../lib/booking-flow";
import { FONT } from "../../theme/font-names";

/** The glass top bar's title on each step: "Book a Pitch" over "Step 2 of 3 · Choose a Game Option". */
function BookingTitle({ step }: { step: BookingStep }) {
  const { subtitle } = bookingStepMeter(step);
  return (
    <View accessible accessibilityRole="header" accessibilityLabel={`Book a Pitch. ${subtitle.replace(" · ", ", ")}`}>
      <Text
        numberOfLines={1}
        style={{ fontFamily: FONT.heading, fontSize: 22, lineHeight: 24, letterSpacing: 0.4, textTransform: "uppercase", color: colors.textPrimary }}
      >
        Book a Pitch
      </Text>
      <Text numberOfLines={1} style={{ fontFamily: FONT.sansMedium, fontSize: 12, color: colors.textSecondary }}>
        {subtitle}
      </Text>
    </View>
  );
}

/** The `headerTitle` option for a step's screen. */
function bookingHeaderTitle(step: BookingStep) {
  return () => <BookingTitle step={step} />;
}

export { BookingTitle, bookingHeaderTitle };
