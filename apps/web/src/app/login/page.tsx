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
      setError("Enter a valid email and password.");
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
    <main className="flex flex-1 flex-col items-center justify-center p-8">
      <form
        onSubmit={onSubmit}
        className="flex w-full max-w-sm flex-col gap-4 rounded-lg border border-gray-200 p-6 dark:border-gray-800"
      >
        <h1 className="text-2xl font-bold">Sign in</h1>
        {notice && !error && (
          <p role="status" className="rounded border border-amber-400 px-3 py-2 text-sm text-amber-600">
            {notice}
          </p>
        )}
        <input
          type="email"
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="rounded border border-gray-300 px-3 py-2 dark:border-gray-700 dark:bg-transparent"
        />
        <input
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="rounded border border-gray-300 px-3 py-2 dark:border-gray-700 dark:bg-transparent"
        />
        {error && <p className="text-sm text-red-500">{error}</p>}
        <button
          type="submit"
          disabled={submitting}
          className="rounded bg-green-600 px-4 py-2 font-medium text-white disabled:opacity-50"
        >
          {submitting ? "Signing in…" : "Sign in"}
        </button>
        <p className="text-center text-sm text-gray-600 dark:text-gray-400">
          Pitch owner accounts are issued by FootConnect. Contact the FootConnect
          team to list your pitch. Players sign in on the FootConnect mobile app.
        </p>
      </form>
    </main>
  );
}
