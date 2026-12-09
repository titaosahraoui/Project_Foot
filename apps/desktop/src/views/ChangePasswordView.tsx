import { PASSWORD_MIN_LENGTH } from "@footconnect/shared";
import { useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthContext";
import { passwordChangeProblem } from "@/lib/auth/passwordChange";

export function ChangePasswordView() {
  const navigate = useNavigate();
  const { user, setUser, signOut } = useAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const problem = passwordChangeProblem({ currentPassword, newPassword, confirmPassword });
    setError(problem);
    if (problem) return;

    setSubmitting(true);
    try {
      // The API keeps this session and signs out the account's others.
      setUser(await api.changePassword({ currentPassword, newPassword }));
      await navigate({ to: "/", replace: true });
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Could not change your password. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function onSignOut() {
    await signOut();
    await navigate({ to: "/login", replace: true });
  }

  const passwordField = (
    id: string,
    label: string,
    value: string,
    onChange: (value: string) => void,
    autoComplete: string,
  ) => (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="password"
        autoComplete={autoComplete}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );

  return (
    <main id="main-content" className="flex min-h-screen flex-1 items-center justify-center p-6">
      <Card className="w-full max-w-sm">
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
          <CardHeader>
            <CardTitle role="heading" aria-level={1} className="font-heading text-2xl uppercase">
              Choose a new password
            </CardTitle>
            <CardDescription>
              {user?.mustChangePassword
                ? "Your account was opened with a temporary password. Choose your own password to continue."
                : "Change the password for your account."}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {passwordField("current-password", "Current password", currentPassword, setCurrentPassword, "current-password")}
            {passwordField("new-password", "New password", newPassword, setNewPassword, "new-password")}
            <p className="-mt-2 text-xs text-muted-foreground">At least {PASSWORD_MIN_LENGTH} characters.</p>
            {passwordField("confirm-password", "Confirm new password", confirmPassword, setConfirmPassword, "new-password")}
            {error && (
              <Alert variant="destructive" aria-live="polite">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
          </CardContent>
          <CardFooter className="flex flex-col gap-2">
            <Button type="submit" disabled={submitting} className="w-full font-heading uppercase">
              {submitting ? "Saving…" : "Save password"}
            </Button>
            <Button type="button" variant="ghost" className="w-full" onClick={() => void onSignOut()}>
              Sign out
            </Button>
          </CardFooter>
        </form>
      </Card>
    </main>
  );
}
