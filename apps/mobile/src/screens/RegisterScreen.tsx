import { useRef, useState } from "react";
import { AccessibilityInfo, Platform, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Check, Circle } from "lucide-react-native";
import { getRegistrationErrorMessage, PASSWORD_MIN_LENGTH } from "@footconnect/shared";
import { PrivacyPolicyLink } from "@/components/screen";
import { Button, haptics } from "@/components/stadium";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";
import { ApiProblem, ExternalSignInButtons, FloodlitPage } from "../components/auth";
import { FormField, PasswordField, type InputRef } from "../components/forms";
import { checkRegister } from "../lib/auth-forms";
import { problemCountAnnouncement, problemFor } from "../lib/form-problems";
import { useAuth } from "../lib/auth-context";
import { WRONG_APP_TITLE } from "../lib/external-sign-in";
import { useStartSignIn, type SignInProblem } from "../lib/use-external-sign-in";
import { apiBaseUrl } from "../lib/api";
import type { AuthStackParamList } from "../navigation";

type Props = NativeStackScreenProps<AuthStackParamList, "Register">;

export function RegisterScreen({ navigation }: Props) {
  const { register } = useAuth();
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [attempted, setAttempted] = useState(false);
  const [apiProblem, setApiProblem] = useState<SignInProblem | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const nameRef = useRef<InputRef>(null);
  const emailRef = useRef<InputRef>(null);
  const passwordRef = useRef<InputRef>(null);

  const external = useStartSignIn({
    onStart: () => setApiProblem(null),
    onPending: (pending) => navigation.navigate("FinishSignIn", { pending }),
    onProblem: showProblem,
  });
  const busy = submitting || external.running !== null;

  const check = checkRegister({ displayName, email, password });
  const problems = attempted && !check.ok ? check.problems : [];
  const nameError = problemFor(problems, "displayName");
  const emailError = problemFor(problems, "email");
  const passwordError = problemFor(problems, "password");
  const ruleMet = password.length >= PASSWORD_MIN_LENGTH;
  const ruleText = `At least ${PASSWORD_MIN_LENGTH} characters`;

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
      if (first === "displayName") nameRef.current?.focus();
      else if (first === "email") emailRef.current?.focus();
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
      await register(check.input);
      haptics.success();
    } catch (registrationError) {
      showProblem({ message: getRegistrationErrorMessage(registrationError, apiBaseUrl), wrongApp: false });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <FloodlitPage
      title="Create your account"
      subtitle="One account for you and your Team."
      footer={
        <View className="items-center">
          <Button variant="plain" role="link" label="Have an account? Sign in" disabled={busy} onPress={() => navigation.navigate("Login")} />
          <PrivacyPolicyLink />
        </View>
      }
    >
      <ExternalSignInButtons running={external.running} disabled={busy} onPress={external.start} />

      <View className="gap-4">
        <FormField label="Name" nativeID="register-name" error={nameError}>
          <Input
            ref={nameRef}
            aria-labelledby="register-name"
            accessibilityLabel={Platform.OS === "ios" ? "Name" : undefined}
            aria-invalid={nameError ? true : undefined}
            className={cn("h-auto min-h-12", nameError && "border-destructive")}
            placeholder="Your name"
            placeholderTextColorClassName="accent-muted-foreground"
            autoCapitalize="words"
            autoComplete="name"
            textContentType="name"
            returnKeyType="next"
            submitBehavior="submit"
            value={displayName}
            onChangeText={setDisplayName}
            onSubmitEditing={() => emailRef.current?.focus()}
          />
        </FormField>

        <FormField label="Email" nativeID="register-email" error={emailError}>
          <Input
            ref={emailRef}
            aria-labelledby="register-email"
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
          nativeID="register-password"
          inputRef={passwordRef}
          value={password}
          onChangeText={setPassword}
          error={passwordError}
          placeholder="Choose a password"
          autoComplete="new-password"
          textContentType="newPassword"
          onSubmitEditing={onSubmit}
        >
          <View className="flex-row items-center gap-2">
            <Icon
              as={ruleMet ? Check : Circle}
              aria-hidden
              importantForAccessibility="no"
              className={cn("size-4", ruleMet ? "text-success" : "text-muted-foreground")}
            />
            <Text
              accessibilityLabel={ruleMet ? `${ruleText}, met` : ruleText}
              className="text-muted-foreground text-sm"
            >
              {ruleText}
            </Text>
          </View>
        </PasswordField>
      </View>

      <ApiProblem title={apiProblem ? (apiProblem.wrongApp ? WRONG_APP_TITLE : "Couldn't create your account") : undefined} message={apiProblem?.message} />

      <Button variant="lime" haptic="none" label="Create account" busy={submitting} disabled={busy} onPress={onSubmit} />
    </FloodlitPage>
  );
}
