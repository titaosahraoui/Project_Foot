"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { getLoginErrorMessage, loginSchema } from "@footconnect/shared";
import { useAuth } from "@/lib/auth-context";
import { apiBaseUrl } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const { login, notice } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError("Enter a valid email address and password.");
      return;
    }

    setSubmitting(true);
    try {
      await login(parsed.data);
      router.push("/");
    } catch (loginError) {
      setError(getLoginErrorMessage(loginError, apiBaseUrl));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main id="main-content" className="flex flex-1 flex-col items-center justify-center p-6 md:p-8 min-h-screen">
      <form
        onSubmit={onSubmit}
        className="flex w-full max-w-sm flex-col gap-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-surface p-6 shadow-xl"
        noValidate
      >
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Sign In</h1>
          <p className="text-xs text-on-surface-variant mt-1">
            Access your Pitch dashboard and Booking requests.
          </p>
        </div>

        {notice && !error && (
          <p role="status" className="rounded-lg border border-amber-400/40 bg-amber-950/30 p-3 text-xs font-medium text-amber-400">
            {notice}
          </p>
        )}

        <div className="flex flex-col gap-1.5">
          <label htmlFor="login-email" className="text-xs font-semibold text-on-surface-variant">
            Email Address
          </label>
          <input
            id="login-email"
            name="email"
            type="email"
            autoComplete="email"
            spellCheck={false}
            placeholder="owner@pitches.dz"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="w-full rounded-lg border border-zinc-700 bg-transparent px-3 py-2.5 text-sm text-white placeholder-zinc-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus:border-transparent transition-all"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="login-password" className="text-xs font-semibold text-on-surface-variant">
            Password
          </label>
          <input
            id="login-password"
            name="password"
            type="password"
            autoComplete="current-password"
            placeholder="••••••••."
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            className="w-full rounded-lg border border-zinc-700 bg-transparent px-3 py-2.5 text-sm text-white placeholder-zinc-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus:border-transparent transition-all"
          />
        </div>

        {error && (
          <div
            role="alert"
            aria-live="polite"
            className="p-3 rounded-lg bg-red-950/40 border border-red-500/30 text-xs text-red-400 font-medium"
          >
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="min-h-[44px] w-full rounded-lg bg-emerald-600 px-4 py-2.5 font-headline text-sm font-bold uppercase tracking-wider text-white shadow hover:bg-emerald-500 disabled:opacity-50 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white flex items-center justify-center"
        >
          {submitting ? "Signing In." : "Sign In"}
        </button>

        <p className="text-center text-xs text-on-surface-variant mt-2">
          Pitch Owner accounts are issued by FootConnect. Contact the FootConnect
          team to list your pitch. Players sign in on the FootConnect mobile app.
        </p>
      </form>
    </main>
  );
}
