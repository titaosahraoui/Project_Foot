"use client";

import Link from "next/link";
import { PitchOwnersList } from "@/components/admin/pitch-owners/PitchOwnersList";
import { useAuth } from "@/lib/auth-context";

export function PitchOwnersPage() {
  const { user, loading } = useAuth();

  if (loading) return null;

  if (!user?.roles.includes("ADMIN")) {
    return (
      <main id="main-content" className="mx-auto max-w-2xl px-4 py-10 text-center">
        <h1 className="text-xl font-bold text-white mb-2">Admins only</h1>
        <p className="text-sm text-[#c4c9ac] mb-6">
          Only FootConnect admins can manage Pitch Owner accounts.
        </p>
        <Link
          href="/"
          className="min-h-[44px] inline-flex items-center justify-center rounded-lg px-4 py-2 text-sm font-semibold text-emerald-400 hover:text-emerald-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        >
          Back to dashboard
        </Link>
      </main>
    );
  }

  return (
    <main id="main-content" className="mx-auto max-w-3xl px-4 py-10">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Pitch Owners</h1>
          <p className="text-sm text-[#c4c9ac] mt-1">
            Everyone who runs pitches on FootConnect. If an owner loses their password, issue a new
            temporary one.
          </p>
        </div>
        <Link
          href="/admin/pitch-owners/create"
          className="min-h-[44px] inline-flex items-center justify-center rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          Create Pitch Owner
        </Link>
      </div>
      <PitchOwnersList />
    </main>
  );
}
