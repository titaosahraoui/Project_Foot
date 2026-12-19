/**
 * PROTOTYPE (#207): Sign in and Register in the Stadium direction. Throwaway.
 *
 * A "Floodlit": the stadium at night, the mark, a big title, the form on a panel. Sign in and
 * Register stay two pages.
 * B "Kick-off tunnel": one page. The loop in three numbered steps up top, then a panel with a
 * Sign in | Create account switch, so changing your mind keeps what you typed.
 *
 * Errors: each field says its problem under it with an icon, the field gets a red border, and a
 * problem from the API shows as a red panel with an icon and words. Sign in is the lime button.
 */
import { getLoginErrorMessage, getRegistrationErrorMessage, getWrongAppMessage, PASSWORD_MIN_LENGTH } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { useNavigation } from "@react-navigation/native";
import { Check, Circle, Info } from "lucide-react-native";
import * as React from "react";
import { AccessibilityInfo, KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import Animated, { FadeIn, FadeInDown, LinearTransition } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FormField, PasswordField, type InputRef } from "@/components/forms";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { LogoLockup } from "../brand";
import { apiBaseUrl } from "../../lib/api";
import { useAuth } from "../../lib/auth-context";
import { checkRegister, checkSignIn } from "../../lib/auth-forms";
import { problemCountAnnouncement, problemFor } from "../../lib/form-problems";
import { FONT } from "../../theme/font-names";
import { Problem, text } from "../prototype-play/kit";
import { success } from "../prototype-play/haptics";
import { StadiumBackdrop } from "../prototype-shell/Backdrop";
import { PressBounce, tick } from "../prototype-shell/motion";
import { BigNumber, LimeButton } from "../prototype-shell/parts";

type Values = { displayName: string; email: string; password: string };
type SetValues = React.Dispatch<React.SetStateAction<Values>>;

function announce(message: string) {
  if (Platform.OS !== "web") AccessibilityInfo.announceForAccessibilityWithOptions(message, { queue: true });
}

/** The sign-in form: email, password, a problem panel, then the lime Sign in. */
function SignInForm({ values, setValues, onRegister }: { values: Values; setValues: SetValues; onRegister?: () => void }) {
  const { login, notice } = useAuth();
  const [attempted, setAttempted] = React.useState(false);
  const [api, setApi] = React.useState<{ title?: string; message: string } | null>(null);
  const [busy, setBusy] = React.useState(false);
  const emailRef = React.useRef<InputRef>(null);
  const passwordRef = React.useRef<InputRef>(null);
  const check = checkSignIn(values);
  const problems = attempted && !check.ok ? check.problems : [];
  const emailError = problemFor(problems, "email");
  const passwordError = problemFor(problems, "password");

  const submit = async () => {
    if (busy) return;
    setAttempted(true);
    setApi(null);
    if (!check.ok) {
      (check.problems[0]?.field === "email" ? emailRef : passwordRef).current?.focus();
      announce(problemCountAnnouncement(check.problems.length));
      return;
    }
    setBusy(true);
    try {
      await login(check.input);
      success();
    } catch (e) {
      const wrongApp = getWrongAppMessage(e);
      const message = wrongApp ?? getLoginErrorMessage(e, apiBaseUrl);
      setApi({ title: wrongApp ? "This app is for Players" : "Couldn't sign you in", message });
      if (Platform.OS === "ios") announce(message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 16 }}>
      <FormField label="Email" nativeID="s-email" error={emailError}>
        <Input
          ref={emailRef}
          aria-labelledby="s-email"
          accessibilityLabel={Platform.OS === "ios" ? "Email" : undefined}
          className={cn("h-auto min-h-12", emailError && "border-destructive")}
          placeholder="you@example.com"
          placeholderTextColorClassName="accent-muted-foreground"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
          returnKeyType="next"
          submitBehavior="submit"
          value={values.email}
          onChangeText={(email) => setValues((v) => ({ ...v, email }))}
          onSubmitEditing={() => passwordRef.current?.focus()}
        />
      </FormField>
      <PasswordField
        nativeID="s-password"
        inputRef={passwordRef}
        value={values.password}
        onChangeText={(password) => setValues((v) => ({ ...v, password }))}
        error={passwordError}
        placeholder="Your password"
        autoComplete="current-password"
        textContentType="password"
        onSubmitEditing={submit}
      />
      <Problem title={api?.title} detail={api?.message} />
      {!api && notice ? (
        <View style={{ flexDirection: "row", gap: 8, padding: 12, borderRadius: 14, backgroundColor: "rgba(255,255,255,0.05)", borderWidth: 1, borderColor: colors.borderDefault }}>
          <Icon as={Info} aria-hidden color={colors.textSecondary} size={18} />
          <Text style={[text.body, { flex: 1 }]}>{notice}</Text>
        </View>
      ) : null}
      <LimeButton label={busy ? "Signing in…" : "Sign in"} onPress={() => void submit()} />
      {onRegister ? (
        <PressBounce accessibilityRole="link" onPress={onRegister} style={{ alignSelf: "center", minHeight: 44, justifyContent: "center", paddingHorizontal: 8 }}>
          <Text style={text.body}>
            No account? <Text style={text.link}>Create one</Text>
          </Text>
        </PressBounce>
      ) : null}
    </View>
  );
}

function RegisterForm({ values, setValues, onSignIn }: { values: Values; setValues: SetValues; onSignIn?: () => void }) {
  const { register } = useAuth();
  const [attempted, setAttempted] = React.useState(false);
  const [apiError, setApiError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const refs = { displayName: React.useRef<InputRef>(null), email: React.useRef<InputRef>(null), password: React.useRef<InputRef>(null) };
  const check = checkRegister(values);
  const problems = attempted && !check.ok ? check.problems : [];
  const nameError = problemFor(problems, "displayName");
  const emailError = problemFor(problems, "email");
  const passwordError = problemFor(problems, "password");
  const ruleMet = values.password.length >= PASSWORD_MIN_LENGTH;

  const submit = async () => {
    if (busy) return;
    setAttempted(true);
    setApiError(null);
    if (!check.ok) {
      refs[check.problems[0]!.field as keyof typeof refs]?.current?.focus();
      announce(problemCountAnnouncement(check.problems.length));
      return;
    }
    setBusy(true);
    try {
      await register(check.input);
      success();
    } catch (e) {
      const message = getRegistrationErrorMessage(e, apiBaseUrl);
      setApiError(message);
      if (Platform.OS === "ios") announce(message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 16 }}>
      <FormField label="Name" nativeID="r-name" error={nameError}>
        <Input
          ref={refs.displayName}
          aria-labelledby="r-name"
          accessibilityLabel={Platform.OS === "ios" ? "Name" : undefined}
          className={cn("h-auto min-h-12", nameError && "border-destructive")}
          placeholder="Your name"
          placeholderTextColorClassName="accent-muted-foreground"
          autoCapitalize="words"
          autoComplete="name"
          textContentType="name"
          returnKeyType="next"
          submitBehavior="submit"
          value={values.displayName}
          onChangeText={(displayName) => setValues((v) => ({ ...v, displayName }))}
          onSubmitEditing={() => refs.email.current?.focus()}
        />
      </FormField>
      <FormField label="Email" nativeID="r-email" error={emailError}>
        <Input
          ref={refs.email}
          aria-labelledby="r-email"
          accessibilityLabel={Platform.OS === "ios" ? "Email" : undefined}
          className={cn("h-auto min-h-12", emailError && "border-destructive")}
          placeholder="you@example.com"
          placeholderTextColorClassName="accent-muted-foreground"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
          returnKeyType="next"
          submitBehavior="submit"
          value={values.email}
          onChangeText={(email) => setValues((v) => ({ ...v, email }))}
          onSubmitEditing={() => refs.password.current?.focus()}
        />
      </FormField>
      <PasswordField
        nativeID="r-password"
        inputRef={refs.password}
        value={values.password}
        onChangeText={(password) => setValues((v) => ({ ...v, password }))}
        error={passwordError}
        placeholder="Choose a password"
        autoComplete="new-password"
        textContentType="newPassword"
        onSubmitEditing={submit}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Icon as={ruleMet ? Check : Circle} aria-hidden color={ruleMet ? colors.success : colors.textMuted} size={15} />
          <Text accessibilityLabel={`At least ${PASSWORD_MIN_LENGTH} characters${ruleMet ? ", met" : ""}`} style={text.muted}>
            At least {PASSWORD_MIN_LENGTH} characters
          </Text>
        </View>
      </PasswordField>
      <Problem title={apiError ? "Couldn't create your account" : null} detail={apiError ?? undefined} />
      <LimeButton label={busy ? "Creating…" : "Create account"} onPress={() => void submit()} />
      {onSignIn ? (
        <PressBounce accessibilityRole="link" onPress={onSignIn} style={{ alignSelf: "center", minHeight: 44, justifyContent: "center", paddingHorizontal: 8 }}>
          <Text style={text.body}>
            Have an account? <Text style={text.link}>Sign in</Text>
          </Text>
        </PressBounce>
      ) : null}
    </View>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1 }}>
      <StadiumBackdrop lines />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ flexGrow: 1, justifyContent: "center", gap: 22, paddingHorizontal: 22, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }}
        >
          {children}
          {__DEV__ ? <Text style={[text.muted, { textAlign: "center", fontSize: 11 }]}>API: {apiBaseUrl}</Text> : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const panel = {
  padding: 20,
  borderRadius: 24,
  backgroundColor: "rgba(19,26,19,0.92)",
  borderWidth: 1,
  borderColor: colors.borderStrong,
  shadowColor: "#000",
  shadowOpacity: 0.6,
  shadowRadius: 22,
  shadowOffset: { width: 0, height: 12 },
} as const;

// ---------------------------------------------------------------------------
// A: Floodlit
// ---------------------------------------------------------------------------

export function SignInA() {
  const nav = useNavigation<any>();
  const [values, setValues] = React.useState<Values>({ displayName: "", email: "", password: "" });
  return (
    <Shell>
      <Animated.View entering={FadeInDown.springify().damping(16)} style={{ gap: 14 }}>
        <LogoLockup size={44} />
        <Text accessibilityRole="header" style={{ fontFamily: FONT.heading, fontSize: 52, lineHeight: 52, color: colors.textPrimary, textTransform: "uppercase" }}>
          Sign in
        </Text>
        <Text style={text.body}>Your Team's next match starts here.</Text>
      </Animated.View>
      <Animated.View entering={FadeInDown.delay(90).springify().damping(16)} style={panel}>
        <SignInForm values={values} setValues={setValues} onRegister={() => nav.navigate("Register")} />
      </Animated.View>
    </Shell>
  );
}

export function RegisterA() {
  const nav = useNavigation<any>();
  const [values, setValues] = React.useState<Values>({ displayName: "", email: "", password: "" });
  return (
    <Shell>
      <Animated.View entering={FadeInDown.springify().damping(16)} style={{ gap: 14 }}>
        <LogoLockup size={44} />
        <Text accessibilityRole="header" style={{ fontFamily: FONT.heading, fontSize: 46, lineHeight: 46, color: colors.textPrimary, textTransform: "uppercase" }}>
          Create your account
        </Text>
        <Text style={text.body}>Join a Team, or start one and be its Captain.</Text>
      </Animated.View>
      <Animated.View entering={FadeInDown.delay(90).springify().damping(16)} style={panel}>
        <RegisterForm values={values} setValues={setValues} onSignIn={() => nav.navigate("Login")} />
      </Animated.View>
    </Shell>
  );
}

// ---------------------------------------------------------------------------
// B: Kick-off tunnel
// ---------------------------------------------------------------------------

const LOOP = ["Find an opponent", "Book a Pitch", "Climb the Leaderboard"];

export function AuthTunnelB({ start }: { start: "signin" | "register" }) {
  const [mode, setMode] = React.useState(start);
  const [values, setValues] = React.useState<Values>({ displayName: "", email: "", password: "" });
  const tabs = [
    { key: "signin" as const, label: "Sign in" },
    { key: "register" as const, label: "Create account" },
  ];
  return (
    <Shell>
      <View style={{ gap: 18 }}>
        <LogoLockup size={36} />
        <View style={{ gap: 10 }}>
          {LOOP.map((step, i) => (
            <Animated.View key={step} entering={FadeInDown.delay(i * 110).springify().damping(15)} style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
              <BigNumber value={`0${i + 1}`} size={40} color={colors.textMuted} />
              <Text style={{ flex: 1, fontFamily: FONT.heading, fontSize: 28, lineHeight: 30, color: colors.textPrimary, textTransform: "uppercase" }}>{step}</Text>
            </Animated.View>
          ))}
        </View>
      </View>
      <Animated.View layout={LinearTransition.springify().damping(18)} style={[panel, { gap: 18 }]}>
        <View accessibilityRole="tablist" style={{ flexDirection: "row", padding: 4, borderRadius: 14, backgroundColor: "rgba(255,255,255,0.05)", borderWidth: 1, borderColor: colors.borderDefault }}>
          {tabs.map((t) => {
            const on = mode === t.key;
            return (
              <PressBounce
                key={t.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                onPress={() => {
                  tick();
                  setMode(t.key);
                }}
                style={{ flex: 1, minHeight: 40, alignItems: "center", justifyContent: "center", borderRadius: 10, backgroundColor: on ? colors.textPrimary : "transparent" }}
              >
                <Text style={{ fontFamily: FONT.sansBold, fontSize: 14, color: on ? colors.bgBase : colors.textSecondary }}>{t.label}</Text>
              </PressBounce>
            );
          })}
        </View>
        <Animated.View key={mode} entering={FadeIn.duration(180)}>
          <Text accessibilityRole="header" style={{ fontFamily: FONT.heading, fontSize: 28, color: colors.textPrimary, textTransform: "uppercase", marginBottom: 12 }}>
            {mode === "signin" ? "Welcome back" : "Join FootConnect"}
          </Text>
          {mode === "signin" ? <SignInForm values={values} setValues={setValues} /> : <RegisterForm values={values} setValues={setValues} />}
        </Animated.View>
      </Animated.View>
    </Shell>
  );
}
