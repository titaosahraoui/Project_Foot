"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { OwnerNavigation } from "@/components/navigation/OwnerNavigation";
import { canAccessAdmin } from "@/components/navigation/owner-navigation-items";

// Display guard only; the API (requireRole("ADMIN")) is the real refusal.
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, loading, logout } = useAuth();
  const isAdmin = canAccessAdmin(user?.roles);

  if (loading) {
    return (
      <div className="flex min-h-screen bg-[#0A0F0A] items-center justify-center text-sm font-mono text-[#8e9379]">
        Loading Admin Center…
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="flex min-h-screen bg-[#0A0F0A] bg-grid-pattern">
        <OwnerNavigation />
        <main id="main-content" className="flex-1 md:pl-64 flex flex-col items-center justify-center p-6 text-center min-h-screen pb-20 md:pb-8">
          <div className="mx-auto max-w-md layer-1 rounded-2xl border border-white/10 p-8 shadow-xl">
            <div className="w-12 h-12 rounded-full bg-red-500/10 border border-red-500/30 flex items-center justify-center text-xl text-red-400 mx-auto mb-4">
              🛡️
            </div>
            <h1 className="text-2xl font-bold text-white mb-2 font-headline">Admins only</h1>
            <p className="text-sm text-[#c4c9ac] mb-6">
              This section is for FootConnect Admins. Pitch Owners cannot access Pitch Owner management or dispute resolution.
            </p>
            <Link
              href="/"
              className="min-h-[44px] inline-flex items-center justify-center rounded-lg bg-[#c3f400] text-[#161e00] px-6 py-2.5 font-headline font-bold uppercase tracking-wider hover:bg-[#abd600] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              Back to Today
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const isPitchOwnersActive = pathname.startsWith("/admin/pitch-owners");
  const isDisputesActive =
    pathname.startsWith("/admin/disputes") || pathname.startsWith("/admin/match-disputes");

  return (
    <div className="flex min-h-screen bg-[#0A0F0A] bg-grid-pattern">
      <OwnerNavigation />

      <main id="main-content" className="flex-1 md:pl-64 flex flex-col min-h-screen pb-20 md:pb-8">
        <header className="min-h-16 border-b border-white/5 bg-[#111412]/80 backdrop-blur-md px-6 py-3 flex flex-wrap items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <span className="font-headline text-lg font-bold text-white tracking-wide uppercase">
              Admin Center
            </span>
            <div className="flex items-center gap-1.5 ml-2">
              <Link
                href="/admin/pitch-owners"
                className={`min-h-[44px] px-3.5 py-2 rounded-lg text-xs font-mono font-bold transition-all inline-flex items-center gap-1.5 ${
                  isPitchOwnersActive
                    ? "bg-[#c3f400] text-[#161e00]"
                    : "text-[#c4c9ac] hover:text-white hover:bg-white/5"
                }`}
              >
                <span>👥</span>
                <span>Pitch Owners</span>
              </Link>
              <Link
                href="/admin/disputes"
                className={`min-h-[44px] px-3.5 py-2 rounded-lg text-xs font-mono font-bold transition-all inline-flex items-center gap-1.5 ${
                  isDisputesActive
                    ? "bg-[#c3f400] text-[#161e00]"
                    : "text-[#c4c9ac] hover:text-white hover:bg-white/5"
                }`}
              >
                <span>⚖️</span>
                <span>Disputes</span>
              </Link>
            </div>
          </div>

          <div className="flex items-center gap-4">
            {user && (
              <div className="flex items-center gap-3">
                <span className="text-xs text-[#c4c9ac] hidden sm:inline">
                  Signed in as <strong className="text-white">{user.displayName}</strong>
                  <span className="ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-mono bg-[#c3f400] text-[#161e00] font-bold">
                    ADMIN
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="min-h-[44px] inline-flex items-center text-xs font-semibold px-4 py-2 rounded-md border border-white/10 text-[#c4c9ac] hover:text-white transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
                >
                  Sign Out
                </button>
              </div>
            )}
          </div>
        </header>

        <div className="flex-1 w-full">
          {children}
        </div>
      </main>
    </div>
  );
}
