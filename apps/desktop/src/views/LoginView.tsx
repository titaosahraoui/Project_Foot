import { getLoginErrorMessage, loginSchema } from "@footconnect/shared";
import { getRouteApi, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { ApiStatus } from "@/components/auth/ApiStatus";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiBaseUrl } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthContext";
import { afterSignIn } from "@/lib/auth/gates";

const route = getRouteApi("/login");

export function LoginView() {
  const { signIn, notice } = useAuth();
  const { redirect } = route.useSearch();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError("Enter a valid email address and password.");
      return;
    }
    setSubmitting(true);
    try {
      await signIn(parsed.data);
      await navigate({ href: afterSignIn(redirect), replace: true });
    } catch (loginError) {
      setError(getLoginErrorMessage(loginError, apiBaseUrl));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main id="main-content" className="flex min-h-screen flex-col items-center justify-center gap-4 p-6">
      <Card className="w-full max-w-sm">
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
          <CardHeader>
            <CardTitle role="heading" aria-level={1} className="font-heading text-2xl uppercase">
              Sign In
            </CardTitle>
            <CardDescription>Access your Pitch dashboard and Booking requests.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {notice && !error && (
              <Alert role="status" className="text-warning">
                <AlertDescription className="text-warning">{notice}</AlertDescription>
              </Alert>
            )}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="login-email">Email Address</Label>
              <Input
                id="login-email"
                type="email"
                autoComplete="email"
                spellCheck={false}
                placeholder="owner@pitches.dz"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="login-password">Password</Label>
              <Input
                id="login-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </div>
            {error && (
              <Alert variant="destructive" aria-live="polite">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
          </CardContent>
          <CardFooter className="flex flex-col gap-4">
            <Button type="submit" disabled={submitting} className="w-full font-heading uppercase">
              {submitting ? "Signing In…" : "Sign In"}
            </Button>
            <p className="text-center text-xs text-muted-foreground">
              Pitch Owner accounts are issued by FootConnect. Contact the FootConnect team to list your
              pitch. Players sign in on the FootConnect mobile app.
            </p>
          </CardFooter>
        </form>
      </Card>
      <ApiStatus />
    </main>
  );
}
