"use client";

import Link from "next/link";
import { useAuth } from "@/lib/auth-context";

// Display guard only; the API (requireRole("ADMIN")) is the real refusal.
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();

  if (loading) return null;

  if (!user?.roles.includes("ADMIN")) {
    return (
      <main id="main-content" className="mx-auto max-w-2xl px-4 py-10 text-center">
        <h1 className="text-xl font-bold text-white mb-2">Admins only</h1>
        <p className="text-sm text-[#c4c9ac] mb-6">This section is for FootConnect Admins.</p>
        <Link href="/" className="min-h-[44px] inline-flex items-center text-sm font-semibold text-emerald-400">
          Back to Today
        </Link>
      </main>
    );
  }

  return <>{children}</>;
}
