import { ApiProblem } from "@/components/auth";
import { PasswordField, type InputRef } from "@/components/forms";
import { ConfirmDialog, ScreenState } from "@/components/screen";
import { Button, haptics, Panel, StatusChip } from "@/components/stadium";
import { PASSWORD_MIN_LENGTH, type MySignInMethods, type SignInMethod } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CircleCheck } from "lucide-react-native";
import * as React from "react";
import { AccessibilityInfo, Platform, ScrollView, Text, View } from "react-native";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth-context";
import { newPasswordProblem } from "../lib/auth-forms";
import { PROVIDER_NAMES } from "../lib/external-sign-in";
import { CANT_CONFIRM, howToConfirm, METHOD_NAMES, methodRows, toProof, whatIsLeft } from "../lib/my-sign-in-methods";
import { queryKeys } from "../lib/query-keys";
import { phonePlatform, PROVIDERS, useAskProvider, useMethodStates } from "../lib/use-external-sign-in";
import { useMySignInMethods } from "../lib/use-my-sign-in-methods";
import { FONT } from "../theme/font-names";

const PROBLEM_TITLE = "Couldn't change your Sign-in methods";

function errorText(err: unknown): string {
  return err instanceof Error && err.message ? err.message : "Check your connection and try again.";
}

function announce(text: string) {
  if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibilityWithOptions(text, { queue: true });
}

function Body({ children }: { children: React.ReactNode }) {
  return (
    <Text style={{ fontFamily: FONT.sans, fontSize: 15, lineHeight: 21, color: colors.textSecondary }}>{children}</Text>
  );
}

/**
 * Sign-in methods: Apple, Google and the password, each with Add or Remove, never Remove for the last
 * one. Adding opens a panel that first asks the Player to confirm: with their password, or by signing
 * in again when they have none.
 */
export function SignInMethodsScreen() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const methods = useMySignInMethods();
  const states = useMethodStates();
  const askProvider = useAskProvider();
  const [adding, setAdding] = React.useState<SignInMethod | null>(null);
  const [removing, setRemoving] = React.useState<SignInMethod | null>(null);
  const [password, setPassword] = React.useState("");
  const [attempted, setAttempted] = React.useState(false);
  const [done, setDone] = React.useState<string | null>(null);
  const passwordRef = React.useRef<InputRef>(null);

  const confirmWith = methods.data ? howToConfirm(methods.data, states) : "checking";

  /** Null when the Player closes a sheet. */
  async function add(method: SignInMethod): Promise<MySignInMethods | null> {
    let confirmation;
    if (confirmWith === "password") confirmation = { password };
    else {
      if (confirmWith === null || confirmWith === "checking") return null;
      const proof = await askProvider(confirmWith);
      if (!proof) return null;
      confirmation = { signIn: toProof(proof, phonePlatform) };
    }
    if (method === "password") {
      return confirmation.signIn ? api.addPassword({ newPassword: password, signIn: confirmation.signIn }) : null;
    }

    const credential = await askProvider(method);
    if (!credential) return null;
    const { identityToken } = credential;
    const input = { identityToken, platform: phonePlatform, confirmation };
    return credential.provider === "apple"
      ? api.connectApple({ ...input, authorizationCode: credential.authorizationCode })
      : api.connectGoogle(input);
  }

  const change = useMutation({
    mutationFn: ({ kind, method }: { kind: "add" | "remove"; method: SignInMethod }) =>
      kind === "add" ? add(method) : api.removeSignInMethod(method),
    onMutate: () => setDone(null),
    onSuccess: (mine, { kind, method }) => {
      if (!mine) return;
      queryClient.setQueryData(queryKeys.mySignInMethods, mine);
      // Removing one ends the account's other sessions, and with them the pushes of every phone, this one's too.
      if (kind === "remove" && user) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.pushRegistration(user.id) });
      }
      close();
      haptics.success();
      const text = `${METHOD_NAMES[method]} ${kind === "add" ? "added" : "removed"}`;
      setDone(text);
      announce(text);
    },
    onError: (error) => {
      void methods.refetch();
      announce(`${PROBLEM_TITLE}. ${errorText(error)}`);
    },
  });

  function close() {
    setAdding(null);
    setPassword("");
    setAttempted(false);
  }

  function openAdd(method: SignInMethod) {
    close();
    change.reset();
    setDone(null);
    setAdding(method);
  }

  if (!methods.data) {
    return methods.isError ? (
      <ScreenState state="error" onRetry={() => void methods.refetch()} />
    ) : (
      <ScreenState state="loading" />
    );
  }

  const mine = methods.data;
  const invalid =
    adding === "password"
      ? newPasswordProblem(password)
      : confirmWith === "password" && !password
        ? "Enter your password."
        : undefined;
  const error = attempted ? invalid : undefined;
  const confirmName = confirmWith === "google" || confirmWith === "apple" ? PROVIDER_NAMES[confirmWith] : null;
  const problem = <ApiProblem title={PROBLEM_TITLE} message={change.isError ? errorText(change.error) : undefined} />;

  const submit = () => {
    if (!adding || change.isPending) return;
    setAttempted(true);
    if (invalid) {
      passwordRef.current?.focus();
      return;
    }
    change.mutate({ kind: "add", method: adding });
  };

  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 20, paddingBottom: 32, gap: 18 }}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <Panel>
        <Body>Every method here opens this account. Keep two, so you still get in if you lose one.</Body>
        {methodRows(mine, states, PROVIDERS).map(({ method, status, action }) => (
          <View key={method} style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48 }}>
            <View accessible style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 16, color: colors.textPrimary }}>
                {METHOD_NAMES[method]}
              </Text>
              <Text style={{ fontFamily: FONT.sans, fontSize: 14, color: colors.textSecondary }}>{status}</Text>
            </View>
            {action ? (
              <Button
                variant="outline"
                label={action === "add" ? "Add" : "Remove"}
                accessibilityLabel={`${action === "add" ? "Add" : "Remove"} ${METHOD_NAMES[method]}`}
                disabled={change.isPending}
                onPress={() => {
                  if (action === "add") return openAdd(method);
                  close();
                  change.reset();
                  setRemoving(method);
                }}
              />
            ) : null}
          </View>
        ))}
        {/* The live region stays mounted; while empty it gives back the gap above it. */}
        <View accessibilityLiveRegion="polite" collapsable={false} style={done ? undefined : { marginTop: -14 }}>
          {done ? <StatusChip word={done} icon={CircleCheck} tone="good" /> : null}
        </View>
        {adding ? null : problem}
      </Panel>

      {adding ? (
        <Panel title={adding === "password" ? "Add a password" : `Add ${METHOD_NAMES[adding]}`}>
          {confirmWith === null ? (
            <Body>{CANT_CONFIRM}</Body>
          ) : adding === "password" ? (
            <Body>
              {`You'll sign in with ${user?.email ?? "your email"} and this password. Next, sign in with ${confirmName ?? "Google or Apple"} once more, to show it's you.`}
            </Body>
          ) : confirmName ? (
            <Body>{`First sign in with ${confirmName} once more, to show it's you. Then sign in with ${METHOD_NAMES[adding]}.`}</Body>
          ) : (
            <Body>{`Enter your password to show it's you. Then sign in with ${METHOD_NAMES[adding]}.`}</Body>
          )}
          {confirmWith !== null && (adding === "password" || confirmWith === "password") ? (
            <PasswordField
              key={adding}
              label={adding === "password" ? "New password" : "Password"}
              nativeID="sign-in-methods-password"
              inputRef={passwordRef}
              value={password}
              onChangeText={setPassword}
              error={error}
              placeholder={adding === "password" ? `At least ${PASSWORD_MIN_LENGTH} characters` : "Your FootConnect password"}
              autoComplete={adding === "password" ? "new-password" : "current-password"}
              textContentType={adding === "password" ? "newPassword" : "password"}
              onSubmitEditing={submit}
            />
          ) : null}
          {problem}
          {confirmWith !== null ? (
            <Button
              variant="lime"
              haptic="none"
              label="Continue"
              busy={change.isPending}
              disabled={confirmWith === "checking"}
              onPress={submit}
            />
          ) : null}
          <Button variant="plain" label="Cancel" disabled={change.isPending} onPress={close} />
        </Panel>
      ) : null}

      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={removing === "password" ? "Remove your password?" : `Remove ${removing ? METHOD_NAMES[removing] : ""}?`}
        description={
          removing
            ? `You can still sign in with ${whatIsLeft(mine, removing)}. Your other phones are signed out.`
            : undefined
        }
        confirmLabel="Remove"
        onConfirm={() => removing && change.mutate({ kind: "remove", method: removing })}
      />
    </ScrollView>
  );
}
