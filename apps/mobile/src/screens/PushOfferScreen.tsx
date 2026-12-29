import { Button } from "@/components/stadium";
import { colors } from "@footconnect/ui";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import * as React from "react";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../lib/auth-context";
import { useNoteNotNow, useTurnOnNotifications } from "../lib/use-push";
import type { SharedPagesParamList } from "../navigation";
import { FONT } from "../theme/font-names";

type Props = NativeStackScreenProps<SharedPagesParamList, "PushOffer">;

/**
 * "Know when they answer": a sheet that comes up by itself after an action that starts a wait
 * (`usePushOffer`). The lime button shows the phone's prompt. Leaving any other way is a Not now.
 */
export function PushOfferScreen({ navigation }: Props) {
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const { asking, turnOn } = useTurnOnNotifications();

  // The swipe and Android's back button close the sheet too. A sign-out doesn't come here.
  const isOn = React.useRef(false);
  const noteNotNow = React.useRef(useNoteNotNow(user?.id));
  React.useEffect(
    () =>
      navigation.addListener("beforeRemove", () => {
        if (!isOn.current) noteNotNow.current();
      }),
    [navigation],
  );

  const ask = async () => {
    isOn.current = await turnOn();
    if (navigation.isFocused()) navigation.goBack();
  };

  return (
    <ScrollView
      className="bg-background"
      contentContainerStyle={{ padding: 20, paddingTop: 28, paddingBottom: Math.max(insets.bottom, 16) + 8, gap: 20 }}
    >
      <View style={{ gap: 4 }}>
        <Text accessibilityRole="header" style={{ fontFamily: FONT.heading, fontSize: 34, lineHeight: 38, textTransform: "uppercase", color: colors.textPrimary }}>
          Know when they answer
        </Text>
        <Text style={{ fontFamily: FONT.sans, fontSize: 15, lineHeight: 21, color: colors.textSecondary }}>
          FootConnect can tell you when a Captain accepts, a Pitch is booked, or a deadline is close.
        </Text>
      </View>
      <View style={{ gap: 8 }}>
        <Button variant="lime" label="Turn on notifications" haptic="none" busy={asking} onPress={() => void ask()} />
        <Button variant="plain" label="Not now" disabled={asking} onPress={() => navigation.goBack()} />
      </View>
    </ScrollView>
  );
}
