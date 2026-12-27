import { useRef, useState } from "react";
import { AccessibilityInfo, Platform, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { getLoginErrorMessage, getWrongAppMessage } from "@footconnect/shared";
import { Button, haptics } from "@/components/stadium";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";
import { ApiProblem, ExternalSignInButtons, FloodlitPage, Notice } from "../components/auth";
import { FormField, PasswordField, type InputRef } from "../components/forms";
import { checkSignIn } from "../lib/auth-forms";
import { problemCountAnnouncement, problemFor } from "../lib/form-problems";
import { useAuth } from "../lib/auth-context";
import { WRONG_APP_TITLE } from "../lib/external-sign-in";
import { useStartSignIn, type SignInProblem } from "../lib/use-external-sign-in";
import { apiBaseUrl } from "../lib/api";
import type { AuthStackParamList } from "../navigation";

type Props = NativeStackScreenProps<AuthStackParamList, "Login">;

export function LoginScreen({ navigation }: Props) {
  const { login, notice, retryRestore } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [attempted, setAttempted] = useState(false);
  const [apiProblem, setApiProblem] = useState<SignInProblem | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const emailRef = useRef<InputRef>(null);
  const passwordRef = useRef<InputRef>(null);

  const external = useStartSignIn({
    onStart: () => setApiProblem(null),
    onPending: (pending) => navigation.navigate("FinishSignIn", { pending }),
    onProblem: showProblem,
  });
  const busy = submitting || external.running !== null;

  const check = checkSignIn({ email, password });
  const problems = attempted && !check.ok ? check.problems : [];
  const emailError = problemFor(problems, "email");
  const passwordError = problemFor(problems, "password");

  function showProblem(problem: SignInProblem) {
    setApiProblem(problem);
    // Android reads the live region that holds the Alert. iOS needs an explicit announcement,
    // once per failed attempt.
    if (Platform.OS === "ios") {
      AccessibilityInfo.announceForAccessibilityWithOptions(
        problem.wrongApp ? `${WRONG_APP_TITLE}. ${problem.message}` : problem.message,
        { queue: true },
      );
    }
  }

  async function onSubmit() {
    if (busy) return;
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
      haptics.success();
    } catch (loginError) {
      const wrongApp = getWrongAppMessage(loginError);
      const message = wrongApp ?? getLoginErrorMessage(loginError, apiBaseUrl);
      showProblem({ message, wrongApp: wrongApp !== null });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <FloodlitPage
      title="Sign in"
      subtitle="Pick up where your Team left off."
      footer={
        <View className="items-center gap-3">
          <Button
            variant="plain"
            role="link"
            label="No account? Create one"
            disabled={busy}
            onPress={() => navigation.navigate("Register")}
          />
          {__DEV__ ? <Text className="text-muted-foreground text-center text-xs">API: {apiBaseUrl}</Text> : null}
        </View>
      }
    >
      <ExternalSignInButtons running={external.running} disabled={busy} onPress={external.start} />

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

      <ApiProblem title={apiProblem ? (apiProblem.wrongApp ? WRONG_APP_TITLE : "Couldn't sign you in") : undefined} message={apiProblem?.message} />
      {!apiProblem ? <Notice message={notice || null} /> : null}

      {retryRestore ? (
        <Button variant="outline" label="Retry session" disabled={busy} onPress={retryRestore} />
      ) : null}

      <Button variant="lime" haptic="none" label="Sign in" busy={submitting} disabled={busy} onPress={onSubmit} />
    </FloodlitPage>
  );
}
