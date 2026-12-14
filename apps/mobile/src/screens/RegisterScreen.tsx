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
import { Check, CircleAlert } from "lucide-react-native";
import { getRegistrationErrorMessage, PASSWORD_MIN_LENGTH } from "@footconnect/shared";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";
import { LogoLockup } from "../components/brand";
import { FormField } from "../components/forms";
import { checkRegister } from "../lib/auth-forms";
import { problemCountAnnouncement, problemFor } from "../lib/form-problems";
import { useAuth } from "../lib/auth-context";
import { apiBaseUrl } from "../lib/api";
import type { AuthStackParamList } from "../navigation";

// The Input kit component types its ref as both TextInput types RN 0.88 exposes.
type InputRef = TextInput & React.ComponentRef<typeof TextInput>;

type Props = NativeStackScreenProps<AuthStackParamList, "Register">;

export function RegisterScreen({ navigation }: Props) {
  const { register } = useAuth();
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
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
      // Android reads the error text's live region. iOS needs an explicit announcement.
      if (Platform.OS === "ios") {
        AccessibilityInfo.announceForAccessibility(problemCountAnnouncement(check.problems.length));
      }
      return;
    }
    setSubmitting(true);
    try {
      await register(check.input);
    } catch (registrationError) {
      const message = getRegistrationErrorMessage(registrationError, apiBaseUrl);
      setApiError(message);
      // Android reads the Alert's role="alert". iOS needs an explicit announcement, once per failed attempt.
      if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibility(message);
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
              Create your account
            </Text>
          </View>

          <View className="gap-4">
            <FormField label="Name" nativeID="register-name" error={nameError}>
              <Input
                ref={nameRef}
                aria-labelledby="register-name"
                aria-invalid={nameError ? true : undefined}
                className="h-12"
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

            <FormField label="Password" nativeID="register-password" error={passwordError}>
              <View>
                <Input
                  ref={passwordRef}
                  aria-labelledby="register-password"
                  aria-invalid={passwordError ? true : undefined}
                  className="h-12 pr-20"
                  placeholder="Choose a password"
                  placeholderTextColorClassName="accent-muted-foreground"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="new-password"
                  textContentType="newPassword"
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
              <View className="flex-row items-center gap-2">
                <Icon
                  as={Check}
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
            </FormField>
          </View>

          {apiError ? (
            <Alert variant="destructive" icon={CircleAlert}>
              <AlertDescription>{apiError}</AlertDescription>
            </Alert>
          ) : null}

          <Button
            className="h-12 w-full"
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
            className="h-11 self-center"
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
