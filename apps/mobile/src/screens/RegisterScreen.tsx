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
import { Check, Circle, CircleAlert } from "lucide-react-native";
import { getRegistrationErrorMessage, PASSWORD_MIN_LENGTH } from "@footconnect/shared";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";
import { LogoLockup } from "../components/brand";
import { FormField, PasswordField, type InputRef } from "../components/forms";
import { checkRegister } from "../lib/auth-forms";
import { problemCountAnnouncement, problemFor } from "../lib/form-problems";
import { useAuth } from "../lib/auth-context";
import { apiBaseUrl } from "../lib/api";
import type { AuthStackParamList } from "../navigation";

type Props = NativeStackScreenProps<AuthStackParamList, "Register">;

export function RegisterScreen({ navigation }: Props) {
  const { register } = useAuth();
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [attempted, setAttempted] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const nameRef = useRef<InputRef>(null);
  const emailRef = useRef<InputRef>(null);
  const passwordRef = useRef<InputRef>(null);

  const check = checkRegister({ displayName, email, password });
  const problems = attempted && !check.ok ? check.problems : [];
  const nameError = problemFor(problems, "displayName");
  const emailError = problemFor(problems, "email");
  const passwordError = problemFor(problems, "password");
  const ruleMet = password.length >= PASSWORD_MIN_LENGTH;
  const ruleText = `At least ${PASSWORD_MIN_LENGTH} characters`;

  async function onSubmit() {
    if (submitting) return;
    setAttempted(true);
    setApiError(null);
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
    } catch (registrationError) {
      const message = getRegistrationErrorMessage(registrationError, apiBaseUrl);
      setApiError(message);
      // Android reads the live region that holds the Alert. iOS needs an explicit announcement,
      // once per failed attempt.
      if (Platform.OS === "ios") {
        AccessibilityInfo.announceForAccessibilityWithOptions(message, { queue: true });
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
              Create your account
            </Text>
          </View>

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

          {/* The live region stays mounted so Android announces what appears in it. */}
          <View
            accessibilityLiveRegion="polite"
            collapsable={false}
            className={cn(!apiError && "-mt-6")}
          >
            {apiError ? (
              <Alert variant="destructive" icon={CircleAlert}>
                <AlertDescription>{apiError}</AlertDescription>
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
            <Text>Create account</Text>
          </Button>

          <Button
            variant="link"
            role="link"
            className="min-h-11 min-w-11 self-center"
            onPress={() => navigation.navigate("Login")}
          >
            <Text className="text-muted-foreground">
              Have an account? <Text className="text-primary font-sans-medium">Sign in</Text>
            </Text>
          </Button>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
