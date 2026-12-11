import { useNavigate } from "@tanstack/react-router";
import { Check, Circle } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { LogoLockup } from "@/components/brand/LogoLockup";
import { FormErrorSummary } from "@/components/forms/FormErrorSummary";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthContext";
import { checkPasswordChange, passwordRules } from "@/lib/auth/passwordChange";
import { problemFor } from "@/lib/formProblems";
import { PASSWORD_MIN_LENGTH } from "@footconnect/shared";
import { cn } from "@/lib/utils";

export function ChangePasswordView() {
  const navigate = useNavigate();
  const { user, setUser, signOut, temporaryPassword } = useAuth();
  // Fixed when the screen opens: a successful save clears mustChangePassword and the remembered password
  // before the app leaves this page, and the form must not switch to the other mode (and its errors) meanwhile.
  const [current] = useState<"temporary" | "current">(() => (user?.mustChangePassword ? "temporary" : "current"));
  // Just after signing in with a temporary password the app remembers it, so the owner isn't asked twice.
  const [remembered] = useState(() => (current === "temporary" ? temporaryPassword : null));

  const [typedCurrent, setTypedCurrent] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const summaryRef = useRef<HTMLDivElement>(null);

  const currentPassword = remembered ?? typedCurrent;
  const check = checkPasswordChange({ currentPassword, newPassword, confirmPassword, current });
  const problems = attempted && !check.ok ? check.problems : [];
  const rules = passwordRules(newPassword, currentPassword);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setAttempted(true);
    setError(null);
    if (!check.ok) {
      if (check.problems.length > 1) requestAnimationFrame(() => summaryRef.current?.focus());
      else document.getElementById(check.problems[0]?.field ?? "")?.focus();
      return;
    }
    setSubmitting(true);
    try {
      // The API keeps this session and signs out the account's others.
      setUser(await api.changePassword(check.input));
      await navigate({ to: "/", replace: true });
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Your password could not be changed. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function onSignOut() {
    await signOut();
    await navigate({ to: "/login", replace: true });
  }

  const field = (id: string, label: string, value: string, onChange: (value: string) => void, autoComplete: string) => {
    const problem = problemFor(problems, id);
    return (
      <Field data-invalid={!!problem}>
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        <Input
          id={id}
          type="password"
          autoComplete={autoComplete}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={!!problem}
          aria-describedby={[id === "new-password" ? "new-password-rules" : null, problem ? `${id}-error` : null].filter(Boolean).join(" ") || undefined}
        />
        {problem && <FieldError id={`${id}-error`}>{problem}</FieldError>}
      </Field>
    );
  };

  const rule = (met: boolean, text: string) => (
    <li className={cn("flex items-center gap-1.5", met ? "text-success" : "text-muted-foreground")}>
      {met ? <Check aria-hidden className="size-3.5" /> : <Circle aria-hidden className="size-3.5" />}
      {text}
      <span className="sr-only">{met ? ", done" : ", not yet"}</span>
    </li>
  );

  return (
    <main id="main-content" className="flex min-h-screen flex-1 flex-col items-center justify-center p-6">
      <div className="flex w-full max-w-[400px] flex-col gap-6">
        <div className="flex flex-col gap-3">
          <LogoLockup />
          <h1 className="font-heading text-3xl font-bold text-foreground">Choose a new password</h1>
          <p className="text-sm text-muted-foreground">
            {current === "temporary"
              ? "You signed in with a temporary password. Choose one only you know."
              : "Change the password for your account."}
          </p>
        </div>

        <Card>
          <CardContent>
            <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
              <FormErrorSummary ref={summaryRef} problems={problems} action="save your password" />
              <FieldGroup>
                {remembered === null &&
                  field(
                    "current-password",
                    current === "temporary" ? "Temporary password" : "Current password",
                    typedCurrent,
                    setTypedCurrent,
                    "current-password",
                  )}
                <div className="flex flex-col gap-2">
                  {field("new-password", "New password", newPassword, setNewPassword, "new-password")}
                  <ul id="new-password-rules" className="flex flex-col gap-1 text-xs">
                    {rule(rules.longEnough, `At least ${PASSWORD_MIN_LENGTH} characters`)}
                    {rule(rules.differs && newPassword.length > 0, `Different from your ${current === "temporary" ? "temporary" : "current"} password`)}
                  </ul>
                </div>
                {field("confirm-password", "Type it again", confirmPassword, setConfirmPassword, "new-password")}
              </FieldGroup>

              {error && (
                <Alert variant="destructive">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}

              <div className="flex flex-col gap-2">
                <Button type="submit" disabled={submitting} className="h-10 w-full">
                  {submitting ? "Saving" : current === "temporary" ? "Save and continue" : "Save password"}
                </Button>
                {current === "temporary" && (
                  <Button type="button" variant="ghost" className="h-10 w-full" onClick={() => void onSignOut()}>
                    Sign out instead
                  </Button>
                )}
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
