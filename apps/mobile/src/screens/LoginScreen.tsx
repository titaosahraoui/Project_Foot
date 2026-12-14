import { useRef, useState } from "react";
import {
  AccessibilityInfo,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  TextInput,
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
import { LogoLockup } from "../components/brand";
import { FormField } from "../components/forms";
import { checkSignIn } from "../lib/auth-forms";
import { problemCountAnnouncement, problemFor } from "../lib/form-problems";
import { useAuth } from "../lib/auth-context";
import { apiBaseUrl } from "../lib/api";
import type { AuthStackParamList } from "../navigation";

// The Input kit component types its ref as both TextInput types RN 0.88 exposes.
type InputRef = TextInput & React.ComponentRef<typeof TextInput>;

type Props = NativeStackScreenProps<AuthStackParamList, "Login">;

type ApiProblem = { message: string; wrongApp: boolean };

export function LoginScreen({ navigation }: Props) {
  const { login, notice } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [apiProblem, setApiProblem] = useState<ApiProblem | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const emailRef = useRef<InputRef>(null);
  const passwordRef = useRef<InputRef>(null);

  const check = checkSignIn({ email, password });
  const problems = attempted && !check.ok ? check.problems : [];
  const emailError = problemFor(problems, "email");
  const passwordError = problemFor(problems, "password");

  async function onSubmit() {
    if (submitting) return;
    setAttempted(true);
    setApiProblem(null);
    if (!check.ok) {
      const first = check.problems[0]?.field;
      if (first === "email") emailRef.current?.focus();
      else passwordRef.current?.focus();
      // Android reads the error text's live region. iOS needs an explicit announcement.
      if (Platform.OS === "ios") {
        AccessibilityInfo.announceForAccessibility(problemCountAnnouncement(check.problems.length));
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
      // Android reads the Alert's role="alert". iOS needs an explicit announcement, once per failed attempt.
      if (Platform.OS === "ios") {
        AccessibilityInfo.announceForAccessibility(
          wrongApp ? `This account uses the FootConnect dashboard. ${message}` : message,
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1 }} className="bg-background">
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
                aria-invalid={emailError ? true : undefined}
                className="h-12"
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

            <FormField label="Password" nativeID="sign-in-password" error={passwordError}>
              <View>
                <Input
                  ref={passwordRef}
                  aria-labelledby="sign-in-password"
                  aria-invalid={passwordError ? true : undefined}
                  className="h-12 pr-20"
                  placeholder="Your password"
                  placeholderTextColorClassName="accent-muted-foreground"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="current-password"
                  textContentType="password"
                  secureTextEntry={!showPassword}
                  returnKeyType="done"
                  value={password}
                  onChangeText={setPassword}
                  onSubmitEditing={onSubmit}
                />
                <Button
                  variant="ghost"
                  className="absolute right-1 top-0.5 h-11 px-3"
                  accessibilityLabel={showPassword ? "Hide password" : "Show password"}
                  onPress={() => setShowPassword((shown) => !shown)}
                >
                  <Text>{showPassword ? "Hide" : "Show"}</Text>
                </Button>
              </View>
            </FormField>
          </View>

          {apiProblem ? (
            <Alert variant="destructive" icon={CircleAlert}>
              {apiProblem.wrongApp ? (
                <AlertTitle>This account uses the FootConnect dashboard</AlertTitle>
              ) : null}
              <AlertDescription>{apiProblem.message}</AlertDescription>
            </Alert>
          ) : notice ? (
            <Alert icon={Info}>
              <AlertDescription>{notice}</AlertDescription>
            </Alert>
          ) : null}

          <Button
            className="h-12 w-full"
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
            className="h-11 self-center"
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
