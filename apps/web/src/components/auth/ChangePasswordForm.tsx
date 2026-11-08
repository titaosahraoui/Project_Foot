"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { PASSWORD_MIN_LENGTH, changePasswordSchema } from "@footconnect/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

const inputClassName =
  "min-h-[44px] w-full rounded-lg border border-zinc-700 bg-transparent px-3 py-2.5 text-sm text-white placeholder-zinc-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus:border-transparent transition-all";

/** The first problem with the form, in words a pitch owner can act on. */
function validationMessage(currentPassword: string, newPassword: string): string | null {
  if (currentPassword.length === 0) return "Enter your current password.";
  if (newPassword.length < PASSWORD_MIN_LENGTH) {
    return `Use at least ${PASSWORD_MIN_LENGTH} characters for the new password.`;
  }
  if (newPassword === currentPassword) return "Choose a password that is different from the current one.";
  if (!changePasswordSchema.safeParse({ currentPassword, newPassword }).success) {
    return "Check the passwords and try again.";
  }
  return null;
}

export function ChangePasswordForm() {
  const router = useRouter();
  const { user, setUser, logout } = useAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    const problem = validationMessage(currentPassword, newPassword);
    if (problem) {
      setError(problem);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("The new passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const updated = await api.changePassword({ currentPassword, newPassword });
      setUser(updated);
      router.replace("/");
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

  async function signOut() {
    await logout();
    router.replace("/login");
  }

  const mustChange = user?.mustChangePassword === true;

  return (
    <div className="w-full max-w-sm rounded-xl border border-zinc-200 dark:border-zinc-800 bg-surface p-6 shadow-xl">
      <h1 className="text-2xl font-bold tracking-tight text-white">Choose a new password</h1>
      <p className="mt-2 text-xs text-on-surface-variant">
        {mustChange
          ? "Your account was opened with a temporary password. Choose your own password to continue."
          : "Change the password for your account."}
      </p>

      <form onSubmit={onSubmit} className="mt-6 flex flex-col gap-4" noValidate>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="current-password" className="text-xs font-semibold text-on-surface-variant">
            Current password
          </label>
          <input
            id="current-password"
            name="currentPassword"
            type="password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            required
            className={inputClassName}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="new-password" className="text-xs font-semibold text-on-surface-variant">
            New password
          </label>
          <input
            id="new-password"
            name="newPassword"
            type="password"
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
            className={inputClassName}
          />
          <span className="text-[11px] text-on-surface-variant">At least {PASSWORD_MIN_LENGTH} characters.</span>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="confirm-password" className="text-xs font-semibold text-on-surface-variant">
            Confirm new password
          </label>
          <input
            id="confirm-password"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
            className={inputClassName}
          />
        </div>

        {error && (
          <div
            role="alert"
            aria-live="polite"
            className="rounded-lg border border-red-500/30 bg-red-950/40 p-3 text-xs font-medium text-red-400"
          >
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="min-h-[44px] w-full rounded-lg bg-emerald-600 px-4 py-2.5 font-headline text-sm font-bold uppercase tracking-wider text-white shadow hover:bg-emerald-500 disabled:opacity-50 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          {submitting ? "Saving…" : "Change password"}
        </button>
      </form>

      <button
        type="button"
        onClick={signOut}
        className="mt-4 min-h-[44px] w-full rounded-lg px-4 py-2 text-xs font-semibold text-on-surface-variant hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
      >
        Sign out
      </button>
    </div>
  );
}
