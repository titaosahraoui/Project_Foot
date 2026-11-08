"use client";

import React from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth-context";
import { OwnerNavigation } from "@/components/navigation/OwnerNavigation";
import { OwnerSchedule } from "@/components/schedule/OwnerSchedule";

export default function SchedulePage() {
  const { user, loading, logout } = useAuth();
  const isAdmin = user?.roles?.includes("ADMIN") ?? false;

  if (!loading && !user) {
    return (
      <div className="flex min-h-screen bg-[#0A0F0A] flex-col items-center justify-center p-6 text-center">
        <h1 className="font-headline text-2xl font-bold text-white">Sign In Required</h1>
        <p className="text-sm text-[#c4c9ac] mt-2">Please sign in to view pitch schedules.</p>
        <Link
          href="/login"
          className="mt-4 min-h-[44px] inline-flex items-center px-6 py-2.5 rounded-lg bg-[#c3f400] text-[#161e00] font-headline font-bold uppercase tracking-wider"
        >
          Sign In
        </Link>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-[#0A0F0A] bg-grid-pattern">
      <OwnerNavigation />

      <main id="main-content" className="flex-1 md:pl-64 flex flex-col min-h-screen pb-20 md:pb-8">
        <header className="h-16 border-b border-white/5 bg-[#111412]/80 backdrop-blur-md px-6 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <span className="font-headline text-lg font-bold text-white tracking-wide uppercase">
              Pitch Schedule
            </span>
            <span className="text-xs font-mono text-[#8e9379] bg-white/5 px-2 py-0.5 rounded">
              Africa/Algiers (UTC+1)
            </span>
          </div>

          <div className="flex items-center gap-4">
            {user && (
              <div className="flex items-center gap-3">
                <span className="text-xs text-[#c4c9ac] hidden sm:inline">
                  Signed in as <strong className="text-white">{user.displayName}</strong>
                  {isAdmin && (
                    <span className="ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-mono bg-[#c3f400] text-[#161e00] font-bold">
                      ADMIN
                    </span>
                  )}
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

        <div className="p-4 md:p-8 max-w-7xl w-full mx-auto">
          <React.Suspense
            fallback={
              <div className="py-24 flex flex-col items-center justify-center text-center">
                <div className="w-8 h-8 border-2 border-[#c3f400] border-t-transparent rounded-full animate-spin mb-4" />
                <span className="text-xs text-[#8e9379] font-mono">
                  Loading schedule in Algiers time.
                </span>
              </div>
            }
          >
            <OwnerSchedule />
          </React.Suspense>
        </div>
      </main>
    </div>
  );
}
