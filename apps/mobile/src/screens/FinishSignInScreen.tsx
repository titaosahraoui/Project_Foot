import { useRef, useState } from "react";
import { AccessibilityInfo, Platform, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { ConfirmDialog, PrivacyPolicyLink } from "@/components/screen";
import { Button, haptics } from "@/components/stadium";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { ApiProblem, FloodlitPage } from "../components/auth";
import { FormField, PasswordField, type InputRef } from "../components/forms";
import { apiBaseUrl, playerSession } from "../lib/api";
import { displayNameProblem } from "../lib/auth-forms";
import {
  answerSignIn,
  externalSignInProblem,
  isExpired,
  PROVIDER_NAMES,
  WRONG_APP_TITLE,
  type SignInAnswer,
} from "../lib/external-sign-in";
import { phonePlatform, type SignInProblem } from "../lib/use-external-sign-in";
import type { AuthStackParamList } from "../navigation";

type Props = NativeStackScreenProps<AuthStackParamList, "FinishSignIn">;

/**
 * Finishes a Google or Apple sign-in: "What's your name?" when no name arrived, or "You already have
 * an account" for the password that connects the two (ADR 0009).
 */
export function FinishSignInScreen({ navigation, route }: Props) {
  const [pending, setPending] = useState(route.params.pending);
  const [value, setValue] = useState("");
  const [attempted, setAttempted] = useState(false);
  const [asking, setAsking] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [problem, setProblem] = useState<SignInProblem | null>(null);
  const inputRef = useRef<InputRef>(null);

  const { credential, need } = pending;
  const provider = PROVIDER_NAMES[credential.provider];
  const invalid = need.kind === "name" ? displayNameProblem(value) : value ? undefined : "Enter your password.";
  const error = attempted ? invalid : undefined;

  async function send(answer: SignInAnswer) {
    if (submitting) return;
    setSubmitting(true);
    setProblem(null);
    try {
      const outcome = await answerSignIn(playerSession, pending, answer, phonePlatform);
      if (outcome.kind === "done") haptics.success();
      if (outcome.kind === "pending") {
        // Something changed meanwhile, such as an account created with this address.
        setPending(outcome.pending);
        setValue("");
        setAttempted(false);
      }
    } catch (err) {
      const next = isExpired(err)
        ? { message: `That took too long. Go back and continue with ${provider} again.`, wrongApp: false }
        : externalSignInProblem(err, apiBaseUrl);
      setProblem(next);
      // Android reads the live region that holds the problem. iOS needs an explicit announcement.
      if (Platform.OS === "ios") {
        AccessibilityInfo.announceForAccessibilityWithOptions(next.message, { queue: true });
      }
    } finally {
      setSubmitting(false);
    }
  }

  function onSubmit() {
    setAttempted(true);
    if (invalid) {
      inputRef.current?.focus();
      return;
    }
    void send(need.kind === "name" ? { displayName: value.trim() } : { password: value });
  }

  const footer = (
    <View className="items-center">
      <Button variant="plain" label="Back" disabled={submitting} onPress={() => navigation.goBack()} />
      {need.kind === "name" ? <PrivacyPolicyLink /> : null}
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={`Use ${provider} instead?`}
        description={`${provider} shows the address is yours. The old password stops working, and every other way into the account is removed.`}
        confirmLabel={`Use ${provider}`}
        cancelLabel="Go back"
        onConfirm={() => void send({ takeOverAddress: true })}
      />
    </View>
  );
  const problemPanel = (
    <ApiProblem
      title={problem ? (problem.wrongApp ? WRONG_APP_TITLE : "Couldn't sign you in") : undefined}
      message={problem?.message}
    />
  );

  if (need.kind === "name") {
    return (
      <FloodlitPage title="What's your name?" subtitle="Your Team and your opponents see it." footer={footer}>
        <FormField label="Name" nativeID="finish-name" error={error}>
          <Input
            ref={inputRef}
            aria-labelledby="finish-name"
            accessibilityLabel={Platform.OS === "ios" ? "Name" : undefined}
            aria-invalid={error ? true : undefined}
            className={cn("h-auto min-h-12", error && "border-destructive")}
            placeholder="Your name"
            placeholderTextColorClassName="accent-muted-foreground"
            autoCapitalize="words"
            autoComplete="name"
            textContentType="name"
            returnKeyType="done"
            value={value}
            onChangeText={setValue}
            onSubmitEditing={onSubmit}
          />
        </FormField>
        {problemPanel}
        <Button variant="lime" haptic="none" label="Create account" busy={submitting} onPress={onSubmit} />
      </FloodlitPage>
    );
  }

  const address = credential.email ?? "This email address";
  return (
    <FloodlitPage
      title="You already have an account"
      subtitle={
        need.canUsePassword
          ? `${address} has a FootConnect password. Enter it once to add ${provider}. Then both work.`
          : `${address} has an account with a different ${provider} account. ${provider} shows the address is yours, so you can take the account over.`
      }
      footer={footer}
    >
      {need.canUsePassword ? (
        <PasswordField
          nativeID="finish-password"
          inputRef={inputRef}
          value={value}
          onChangeText={setValue}
          error={error}
          placeholder="Your FootConnect password"
          autoComplete="current-password"
          textContentType="password"
          onSubmitEditing={onSubmit}
        />
      ) : null}
      {problemPanel}
      {need.canUsePassword ? (
        <Button variant="lime" haptic="none" label="Sign in" busy={submitting} onPress={onSubmit} />
      ) : null}
      {need.canTakeOver ? (
        <Button
          variant={need.canUsePassword ? "plain" : "lime"}
          label={need.canUsePassword ? "I don't know my password" : "Take over the account"}
          disabled={submitting}
          onPress={() => setAsking(true)}
        />
      ) : null}
    </FloodlitPage>
  );
}
