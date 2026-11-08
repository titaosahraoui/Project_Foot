"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { OwnerShell } from "@/components/navigation/OwnerShell";
import {
  canAccessAdmin,
  getAdminNavItems,
  isRouteActive,
} from "@/lib/owner-navigation-items";

// Display guard only; the API (requireRole("ADMIN")) is the real refusal.
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, loading, logout } = useAuth();
  const isAdmin = canAccessAdmin(user?.roles);
  const adminNavItems = getAdminNavItems(user?.roles);

  if (loading) {
    return (
      <div className="flex min-h-screen bg-layer-0 items-center justify-center text-sm font-mono text-outline">
        Loading Admin Center…
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <OwnerShell mainClassName="flex flex-col items-center justify-center p-6 text-center min-h-screen pb-20 md:pb-8">
          <div className="mx-auto max-w-md layer-1 rounded-2xl border border-white/10 p-8 shadow-xl">
            <div className="w-12 h-12 rounded-full bg-red-500/10 border border-red-500/30 flex items-center justify-center text-xl text-red-400 mx-auto mb-4">
              🛡️
            </div>
            <h1 className="text-2xl font-bold text-white mb-2 font-headline">Admins only</h1>
            <p className="text-sm text-on-surface-variant mb-6">
              This section is for FootConnect Admins. Pitch Owners cannot access Pitch Owner management or dispute resolution.
            </p>
            <Link
              href="/"
              className="min-h-[44px] inline-flex items-center justify-center rounded-lg bg-brand text-on-brand px-6 py-2.5 font-headline font-bold uppercase tracking-wider hover:bg-brand-press transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              Back to Today
            </Link>
          </div>
        </OwnerShell>
    );
  }

  return (
    <OwnerShell>
        <header className="min-h-16 border-b border-white/5 bg-surface/80 backdrop-blur-md px-6 py-3 flex flex-wrap items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <span className="font-headline text-lg font-bold text-white tracking-wide uppercase">
              Admin Center
            </span>
            <div className="flex items-center gap-1.5 ml-2">
              {adminNavItems.map((item) => {
                const active = isRouteActive(item.href, pathname);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`min-h-[44px] px-3.5 py-2 rounded-lg text-xs font-mono font-bold transition-all inline-flex items-center gap-1.5 ${
                      active
                        ? "bg-brand text-on-brand"
                        : "text-on-surface-variant hover:text-white hover:bg-white/5"
                    }`}
                  >
                    <span>{item.icon}</span>
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-4">
            {user && (
              <div className="flex items-center gap-3">
                <span className="text-xs text-on-surface-variant hidden sm:inline">
                  Signed in as <strong className="text-white">{user.displayName}</strong>
                  <span className="ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-mono bg-brand text-on-brand font-bold">
                    ADMIN
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="min-h-[44px] inline-flex items-center text-xs font-semibold px-4 py-2 rounded-md border border-white/10 text-on-surface-variant hover:text-white transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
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
      </OwnerShell>
  );
}
