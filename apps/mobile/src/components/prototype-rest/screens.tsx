/**
 * PROTOTYPE (#207): the screens App.tsx mounts. Each picks its variant from its switcher; "0"
 * renders Spec 15's screen unchanged. Stadium variants hide the native header and draw a glass one.
 */
import { useNavigation } from "@react-navigation/native";
import * as React from "react";
import { View } from "react-native";
import { BookingReviewScreen } from "../../screens/BookingReviewScreen";
import { ChooseGameOptionScreen } from "../../screens/ChooseGameOptionScreen";
import { ChoosePitchScreen } from "../../screens/ChoosePitchScreen";
import { ChooseSlotScreen } from "../../screens/ChooseSlotScreen";
import { LeaderboardScreen } from "../../screens/LeaderboardScreen";
import { LoginScreen } from "../../screens/LoginScreen";
import { NotificationsScreen } from "../../screens/NotificationsScreen";
import { ProfileScreen } from "../../screens/ProfileScreen";
import { RegisterScreen } from "../../screens/RegisterScreen";
import { AuthTunnelB, RegisterA, SignInA } from "./auth";
import { BookingReviewSheet, BookOnePageB, BookOptionA, BookPitchA, BookSlotA } from "./booking";
import { LeaderboardLadderB, LeaderboardPodiumA } from "./leaderboard";
import { NotificationsByKindB, NotificationsInboxA } from "./notifications";
import { ProfileCardA, ProfileLockerB } from "./profile";
import { RestSwitcher } from "./Switcher";
import { useRestVariant, type RestScreenKey } from "./variant";

/** Stadium pages draw their own glass top bar; today's screens keep the native header. */
function useNativeHeader(show: boolean | undefined) {
  const nav = useNavigation<any>();
  React.useLayoutEffect(() => {
    if (show !== undefined) nav.setOptions({ headerShown: show });
  }, [nav, show]);
}

function switched(screen: RestScreenKey, today: React.ComponentType<any>, a: React.ComponentType<any>, b: React.ComponentType<any>, opts: { header?: boolean; y?: number } = {}) {
  const Today = today;
  const A = a;
  const B = b;
  return function Switched(props: any) {
    const { variant } = useRestVariant(screen);
    // Pushed pages show the native header only for today's screen.
    useNativeHeader(opts.header ? variant === "0" : undefined);
    return (
      <View style={{ flex: 1 }}>
        {variant === "0" ? <Today {...props} /> : variant === "A" ? <A {...props} /> : <B {...props} />}
        <RestSwitcher screen={screen} y={opts.y} />
      </View>
    );
  };
}

// The Booking flow. B is one page, so it lives on Choose a Pitch; its later steps are A's.
export const PrototypeChoosePitch = switched("booking", ChoosePitchScreen, BookPitchA, BookOnePageB, { header: true });
export const PrototypeChooseGameOption = switched("booking", ChooseGameOptionScreen, BookOptionA, BookOptionA, { header: true });
export const PrototypeChooseSlot = switched("booking", ChooseSlotScreen, BookSlotA, BookSlotA, { header: true });

/** The review sheet follows the Booking flow's switcher: "0" keeps Spec 15's sheet. */
export function PrototypeBookingReview(props: any) {
  const { variant } = useRestVariant("booking");
  return variant === "0" ? <BookingReviewScreen {...props} /> : <BookingReviewSheet />;
}

export const PrototypeNotifications = switched("notifications", NotificationsScreen, NotificationsInboxA, NotificationsByKindB, { header: true });
export const PrototypeLeaderboard = switched("leaderboard", LeaderboardScreen, LeaderboardPodiumA, LeaderboardLadderB, { header: true });
export const PrototypeProfile = switched("profile", ProfileScreen, ProfileCardA, ProfileLockerB);

function TunnelSignIn() {
  return <AuthTunnelB start="signin" />;
}
function TunnelRegister() {
  return <AuthTunnelB start="register" />;
}
export const PrototypeLogin = switched("auth", LoginScreen, SignInA, TunnelSignIn, { y: 12 });
export const PrototypeRegister = switched("auth", RegisterScreen, RegisterA, TunnelRegister, { y: 12 });

export { ProfileEditSheet } from "./profile";
