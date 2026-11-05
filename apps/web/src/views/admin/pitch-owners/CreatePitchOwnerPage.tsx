"use client";

import Link from "next/link";
import { CreatePitchOwnerForm } from "@/components/admin/pitch-owners/CreatePitchOwnerForm";
import { useAuth } from "@/lib/auth-context";

export function CreatePitchOwnerPage() {
  const { user, loading } = useAuth();

  if (loading) return null;

  if (!user?.roles.includes("ADMIN")) {
    return (
      <main id="main-content" className="mx-auto max-w-2xl px-4 py-10 text-center">
        <h1 className="text-xl font-bold text-white mb-2">Admins only</h1>
        <p className="text-sm text-[#c4c9ac] mb-6">
          Only FootConnect admins can create Pitch Owner accounts.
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
    <main id="main-content" className="mx-auto max-w-2xl px-4 py-10">
      <nav aria-label="Breadcrumb" className="mb-2 text-xs font-semibold text-[#8e9379]">
        Pitch Owners <span aria-hidden="true">›</span> Create
      </nav>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">Create Pitch Owner</h1>
        <p className="text-sm text-[#c4c9ac] mt-1">
          FootConnect opens the account and generates a temporary password. Pass it on by phone or
          WhatsApp; the owner chooses a new password at first sign-in.
        </p>
      </div>
      <CreatePitchOwnerForm />
    </main>
  );
}
