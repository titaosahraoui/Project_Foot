import { useRef, useState } from "react";
import {
  AccessibilityInfo,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { CircleAlert, Info } from "lucide-react-native";
import { getLoginErrorMessage, getWrongAppMessage } from "@footconnect/shared";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";
import { LogoLockup } from "../components/brand";
import { FormField, PasswordField, type InputRef } from "../components/forms";
import { checkSignIn } from "../lib/auth-forms";
import { problemCountAnnouncement, problemFor } from "../lib/form-problems";
import { useAuth } from "../lib/auth-context";
import { apiBaseUrl } from "../lib/api";
import type { AuthStackParamList } from "../navigation";

type Props = NativeStackScreenProps<AuthStackParamList, "Login">;

const WRONG_APP_TITLE = "This app is for Players";

type ApiProblem = { message: string; wrongApp: boolean };

export function LoginScreen({ navigation }: Props) {
  const { login, notice } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [attempted, setAttempted] = useState(false);
  const [apiProblem, setApiProblem] = useState<ApiProblem | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const emailRef = useRef<InputRef>(null);
  const passwordRef = useRef<InputRef>(null);

  const check = checkSignIn({ email, password });
  const problems = attempted && !check.ok ? check.problems : [];
  const emailError = problemFor(problems, "email");
  const passwordError = problemFor(problems, "password");
  const alertShown = apiProblem !== null || (notice !== null && notice !== "");

  async function onSubmit() {
    if (submitting) return;
    setAttempted(true);
    setApiProblem(null);
    if (!check.ok) {
      const first = check.problems[0]?.field;
      if (first === "email") emailRef.current?.focus();
      else passwordRef.current?.focus();
      // Each error text is a live region, which reads the message but not the count.
      // Announce the count on both phones, queued behind the speech for the focused field.
      if (Platform.OS !== "web") {
        AccessibilityInfo.announceForAccessibilityWithOptions(
          problemCountAnnouncement(check.problems.length),
          { queue: true },
        );
      }
      return;
    }
    setSubmitting(true);
    try {
      await login(check.input);
    } catch (loginError) {
      const wrongApp = getWrongAppMessage(loginError);
      const message = wrongApp ?? getLoginErrorMessage(loginError, apiBaseUrl);
      setApiProblem({ message, wrongApp: wrongApp !== null });
      // Android reads the live region that holds the Alert. iOS needs an explicit announcement,
      // once per failed attempt.
      if (Platform.OS === "ios") {
        AccessibilityInfo.announceForAccessibilityWithOptions(
          wrongApp ? `${WRONG_APP_TITLE}. ${message}` : message,
          { queue: true },
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <KeyboardAvoidingView
        className="bg-background flex-1"
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerClassName="grow justify-center gap-6 px-6 py-8"
        >
          <View className="gap-6">
            <LogoLockup size={48} />
            <Text
              accessibilityRole="header"
              className="font-heading text-foreground text-[32px] leading-10"
            >
              Sign in
            </Text>
          </View>

          <View className="gap-4">
            <FormField label="Email" nativeID="sign-in-email" error={emailError}>
              <Input
                ref={emailRef}
                aria-labelledby="sign-in-email"
                accessibilityLabel={Platform.OS === "ios" ? "Email" : undefined}
                aria-invalid={emailError ? true : undefined}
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
                value={email}
                onChangeText={setEmail}
                onSubmitEditing={() => passwordRef.current?.focus()}
              />
            </FormField>

            <PasswordField
              nativeID="sign-in-password"
              inputRef={passwordRef}
              value={password}
              onChangeText={setPassword}
              error={passwordError}
              placeholder="Your password"
              autoComplete="current-password"
              textContentType="password"
              onSubmitEditing={onSubmit}
            />
          </View>

          {/* The live region stays mounted so Android announces what appears in it. */}
          <View
            accessibilityLiveRegion="polite"
            collapsable={false}
            className={cn(!alertShown && "-mt-6")}
          >
            {apiProblem ? (
              <Alert variant="destructive" icon={CircleAlert}>
                {apiProblem.wrongApp ? (
                  <AlertTitle className="leading-snug">{WRONG_APP_TITLE}</AlertTitle>
                ) : null}
                <AlertDescription>{apiProblem.message}</AlertDescription>
              </Alert>
            ) : notice ? (
              <Alert icon={Info}>
                <AlertDescription>{notice}</AlertDescription>
              </Alert>
            ) : null}
          </View>

          <Button
            className="h-auto min-h-12 w-full"
            disabled={submitting}
            accessibilityState={{ disabled: submitting, busy: submitting }}
            onPress={onSubmit}
          >
            {submitting ? <ActivityIndicator colorClassName="accent-primary-foreground" /> : null}
            <Text>Sign in</Text>
          </Button>

          <Button
            variant="link"
            role="link"
            className="min-h-11 min-w-11 self-center"
            onPress={() => navigation.navigate("Register")}
          >
            <Text className="text-muted-foreground">
              No account? <Text className="text-primary font-sans-medium">Create one</Text>
            </Text>
          </Button>

          {__DEV__ ? (
            <Text className="text-muted-foreground text-center text-xs">API: {apiBaseUrl}</Text>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
