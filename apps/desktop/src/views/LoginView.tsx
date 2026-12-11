import { getLoginErrorMessage, getWrongAppMessage } from "@footconnect/shared";
import { getRouteApi, useNavigate } from "@tanstack/react-router";
import { useRef, useState, type FormEvent } from "react";
import { ApiStatus } from "@/components/auth/ApiStatus";
import { LogoLockup } from "@/components/brand/LogoLockup";
import { FormErrorSummary } from "@/components/forms/FormErrorSummary";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { apiBaseUrl } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthContext";
import { afterSignIn } from "@/lib/auth/gates";
import { checkSignIn } from "@/lib/auth/signInForm";
import { problemFor } from "@/lib/formProblems";

const route = getRouteApi("/login");

type SubmitError = { kind: "wrong-app" | "other"; message: string };

export function LoginView() {
  const { signIn, notice } = useAuth();
  const { redirect } = route.useSearch();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState<SubmitError | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const summaryRef = useRef<HTMLDivElement>(null);

  const check = checkSignIn({ email, password });
  const problems = attempted && !check.ok ? check.problems : [];
  const emailProblem = problemFor(problems, "login-email");
  const passwordProblem = problemFor(problems, "login-password");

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
      await signIn(check.input);
      await navigate({ href: afterSignIn(redirect), replace: true });
    } catch (loginError) {
      const wrongApp = getWrongAppMessage(loginError);
      setError(wrongApp ? { kind: "wrong-app", message: wrongApp } : { kind: "other", message: getLoginErrorMessage(loginError, apiBaseUrl) });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main id="main-content" className="flex min-h-screen flex-col items-center justify-center gap-4 p-6">
      <div className="flex w-full max-w-[400px] flex-col gap-6">
        <div className="flex flex-col gap-3">
          <LogoLockup />
          <h1 className="font-heading text-3xl font-bold text-foreground">Sign in</h1>
          <p className="text-sm text-muted-foreground">For Pitch Owners and Admins. Players use the FootConnect mobile app.</p>
        </div>

        <Card>
          <CardContent>
            <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
              {notice && !error && (
                <Alert role="status">
                  <AlertDescription className="text-warning">{notice}</AlertDescription>
                </Alert>
              )}
              <FormErrorSummary ref={summaryRef} problems={problems} action="sign in" />

              <FieldGroup>
                <Field data-invalid={!!emailProblem}>
                  <FieldLabel htmlFor="login-email">Email</FieldLabel>
                  <Input
                    id="login-email"
                    type="email"
                    autoComplete="username"
                    spellCheck={false}
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    aria-invalid={!!emailProblem}
                    aria-describedby={emailProblem ? "login-email-error" : undefined}
                  />
                  {emailProblem && <FieldError id="login-email-error">{emailProblem}</FieldError>}
                </Field>

                <Field data-invalid={!!passwordProblem}>
                  <FieldLabel htmlFor="login-password">Password</FieldLabel>
                  <InputGroup>
                    <InputGroupInput
                      id="login-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      aria-invalid={!!passwordProblem}
                      aria-describedby={passwordProblem ? "login-password-error" : undefined}
                    />
                    <InputGroupAddon align="inline-end">
                      <InputGroupButton
                        type="button"
                        size="sm"
                        aria-pressed={showPassword}
                        aria-controls="login-password"
                        onClick={() => setShowPassword((shown) => !shown)}
                      >
                        {showPassword ? "Hide" : "Show"}
                      </InputGroupButton>
                    </InputGroupAddon>
                  </InputGroup>
                  {passwordProblem && <FieldError id="login-password-error">{passwordProblem}</FieldError>}
                </Field>
              </FieldGroup>

              {error?.kind === "wrong-app" && (
                <Alert>
                  <AlertTitle className="text-warning">This is a Player account</AlertTitle>
                  <AlertDescription>{error.message}</AlertDescription>
                </Alert>
              )}
              {error?.kind === "other" && (
                <Alert variant="destructive">
                  <AlertDescription>{error.message}</AlertDescription>
                </Alert>
              )}

              <Button type="submit" disabled={submitting} className="h-10 w-full">
                {submitting ? "Signing in" : "Sign in"}
              </Button>
              <p className="text-sm text-muted-foreground">Forgot your password? Ask your FootConnect Admin for a new temporary password.</p>
            </form>
          </CardContent>
        </Card>
        <ApiStatus />
      </div>
    </main>
  );
}
