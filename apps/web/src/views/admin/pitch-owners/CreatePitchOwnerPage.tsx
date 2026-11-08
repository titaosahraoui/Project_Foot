"use client";

import Link from "next/link";
import { CreatePitchOwnerForm } from "@/components/admin/pitch-owners/CreatePitchOwnerForm";
import { useAuth } from "@/lib/auth-context";

export function CreatePitchOwnerPage() {
  const { user, loading } = useAuth();

  if (loading || !user?.roles.includes("ADMIN")) return null;

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 w-full">
      <nav aria-label="Breadcrumb" className="mb-2 text-xs font-semibold text-outline">
        Pitch Owners <span aria-hidden="true">›</span> Create
      </nav>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">Create Pitch Owner</h1>
        <p className="text-sm text-on-surface-variant mt-1">
          FootConnect opens the account and generates a temporary password. Pass it on by phone or
          WhatsApp; the owner chooses a new password at first sign-in.
        </p>
      </div>
      <CreatePitchOwnerForm />
    </div>
  );
}
