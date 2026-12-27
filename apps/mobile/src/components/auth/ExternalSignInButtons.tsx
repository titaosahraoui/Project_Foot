import { PressBounce } from "@/components/stadium";
import { Text } from "@/components/ui/text";
import { colors, googleButton } from "@footconnect/ui";
import * as AppleAuthentication from "expo-apple-authentication";
import * as React from "react";
import { ActivityIndicator, Image, View, type ViewStyle } from "react-native";
import Svg, { Path } from "react-native-svg";
import { PROVIDER_NAMES, type MethodState, type Provider } from "../../lib/external-sign-in";
import { PROVIDERS, useMethodStates } from "../../lib/use-external-sign-in";
import { FONT } from "../../theme/font-names";

const HEIGHT = 48;
const RADIUS = 14;
const ROW: ViewStyle = {
  minHeight: HEIGHT,
  borderRadius: RADIUS,
  borderWidth: 1,
  paddingHorizontal: 16,
  paddingVertical: 8,
  flexDirection: "row",
  flexWrap: "wrap",
  alignItems: "center",
  alignContent: "center",
  justifyContent: "center",
  columnGap: 10,
};
const WHITE: ViewStyle = { ...ROW, backgroundColor: googleButton.fill, borderColor: googleButton.stroke };
const GREY: ViewStyle = { ...ROW, backgroundColor: colors.surfaceContainerHigh, borderColor: colors.borderDefault };

/** Drawn from the logo in Google's button assets, whose gradient React Native can't draw as SVG. */
function GoogleLogo() {
  return <Image source={require("../../../assets/google-g.png")} style={{ width: 20, height: 20 }} />;
}

function AppleLogo() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24">
      <Path
        fill={colors.textPrimary}
        d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"
      />
    </Svg>
  );
}

function ExternalSignInButton({
  provider,
  state,
  busy,
  disabled,
  onPress,
}: {
  provider: Provider;
  state: MethodState;
  /** Its own sign-in is running. */
  busy: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const label = `Continue with ${PROVIDER_NAMES[provider]}`;

  if (state === "ready" && !busy && provider === "apple") {
    // The system draws this button, so it's always Apple's current design.
    return (
      <View pointerEvents={disabled ? "none" : "auto"} style={{ opacity: disabled ? 0.6 : 1 }}>
        <AppleAuthentication.AppleAuthenticationButton
          buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
          buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
          cornerRadius={RADIUS}
          style={{ height: HEIGHT }}
          onPress={onPress}
        />
      </View>
    );
  }

  if (state === "ready") {
    return (
      <PressBounce
        role="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled, busy }}
        disabled={disabled}
        onPress={onPress}
        style={[WHITE, disabled && !busy && { opacity: 0.6 }]}
      >
        {busy ? (
          <ActivityIndicator color={googleButton.text} />
        ) : (
          <>
            <GoogleLogo />
            <Text style={{ fontFamily: FONT.googleButton, fontSize: 17, color: googleButton.text }}>{label}</Text>
          </>
        )}
      </PressBounce>
    );
  }

  const soon = state === "soon";
  return (
    <View
      accessible
      role="button"
      accessibilityLabel={soon ? `${label}, coming soon` : label}
      aria-disabled
      style={GREY}
    >
      <View style={{ opacity: 0.38 }}>{provider === "google" ? <GoogleLogo /> : <AppleLogo />}</View>
      <Text className="text-muted-foreground text-base">{label}</Text>
      {soon ? <Text className="text-text-secondary text-xs">Coming soon</Text> : null}
    </View>
  );
}

/** Google and Apple above the email form: both on iPhone, Google on Android. */
export function ExternalSignInButtons({
  running,
  disabled,
  onPress,
}: {
  running: Provider | null;
  disabled: boolean;
  onPress: (provider: Provider) => void;
}) {
  const states = useMethodStates();
  return (
    <View className="gap-3">
      {PROVIDERS.map((provider) => (
        <ExternalSignInButton
          key={provider}
          provider={provider}
          state={states[provider]}
          busy={running === provider}
          disabled={disabled}
          onPress={() => onPress(provider)}
        />
      ))}
      <View className="flex-row items-center gap-3 pt-1">
        <View className="bg-border h-px flex-1" />
        <Text className="text-muted-foreground text-sm">or with your email</Text>
        <View className="bg-border h-px flex-1" />
      </View>
    </View>
  );
}
