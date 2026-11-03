"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  getRegistrationErrorMessage,
  registerSchema,
} from "@footconnect/shared";
import { apiBaseUrl } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

export default function RegisterPage() {
  const router = useRouter();
  const { register } = useAuth();
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    const parsed = registerSchema.safeParse({ displayName, email, password });
    if (!parsed.success) {
      setError("Check your name, email, and ensure password has at least 8 characters.");
      return;
    }

    setSubmitting(true);
    try {
      await register(parsed.data);
      router.push("/");
    } catch (registrationError) {
      setError(getRegistrationErrorMessage(registrationError, apiBaseUrl));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main id="main-content" className="flex flex-1 flex-col items-center justify-center p-6 md:p-8 min-h-screen">
      <form
        onSubmit={onSubmit}
        className="flex w-full max-w-sm flex-col gap-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-[#111412] p-6 shadow-xl"
        noValidate
      >
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Create Account</h1>
          <p className="text-xs text-[#c4c9ac] mt-1">
            Register your arena facility or join FootConnect.
          </p>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="register-name" className="text-xs font-semibold text-[#c4c9ac]">
            Display Name
          </label>
          <input
            id="register-name"
            name="displayName"
            type="text"
            autoComplete="name"
            placeholder="e.g. Arena Manager Algiers."
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            required
            className="w-full rounded-lg border border-zinc-700 bg-transparent px-3 py-2.5 text-sm text-white placeholder-zinc-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus:border-transparent transition-all"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="register-email" className="text-xs font-semibold text-[#c4c9ac]">
            Email Address
          </label>
          <input
            id="register-email"
            name="email"
            type="email"
            autoComplete="email"
            spellCheck={false}
            placeholder="manager@arena.dz."
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
            className="w-full rounded-lg border border-zinc-700 bg-transparent px-3 py-2.5 text-sm text-white placeholder-zinc-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus:border-transparent transition-all"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="register-password" className="text-xs font-semibold text-[#c4c9ac]">
            Password (8+ characters)
          </label>
          <input
            id="register-password"
            name="password"
            type="password"
            autoComplete="new-password"
            placeholder="••••••••."
            value={password}
            onChange={(event) => setPassword(event.target.value)}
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
          {submitting ? "Creating Account." : "Create Account"}
        </button>

        <p className="text-center text-xs text-[#c4c9ac] mt-2">
          Already registered?{" "}
          <Link
            href="/login"
            className="font-semibold text-emerald-500 hover:text-emerald-400 underline underline-offset-2 p-1 inline-block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded"
          >
            Sign In
          </Link>
        </p>
      </form>
    </main>
  );
}
