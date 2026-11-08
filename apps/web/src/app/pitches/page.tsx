"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import type { Pitch } from "@footconnect/shared";
import { formatPitchPrice } from "@footconnect/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { OwnerNavigation } from "@/components/navigation/OwnerNavigation";

export default function PitchesPage() {
  const { user, loading: authLoading } = useAuth();

  const { data: pitches, isLoading, error, refetch } = useQuery<Pitch[]>({
    queryKey: ["my-pitches"],
    queryFn: () => api.getMyPitches(),
    enabled: !!user,
  });

  if (authLoading) {
    return (
      <main id="main-content" className="flex flex-1 items-center justify-center p-12 text-gray-400" aria-busy="true">
        <span>Loading session.</span>
      </main>
    );
  }

  if (!user) {
    return (
      <main id="main-content" className="flex flex-1 flex-col items-center justify-center gap-4 p-12 text-center min-h-[60vh]">
        <h1 className="text-2xl font-bold text-white">Pitch Owner Dashboard</h1>
        <p className="text-gray-400 text-sm">Please sign in to manage your stadium pitches and availability.</p>
        <Link
          href="/login"
          className="min-h-[44px] inline-flex items-center justify-center rounded-lg bg-emerald-600 px-6 py-2.5 font-headline font-bold uppercase tracking-wider text-white shadow-md hover:bg-emerald-500 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          Sign In
        </Link>
      </main>
    );
  }

  return (
    <div className="flex min-h-screen bg-[#0A0F0A] bg-grid-pattern">
      <OwnerNavigation />

      <main id="main-content" className="flex-1 md:pl-64 flex flex-col min-h-screen pb-20 md:pb-8">
        <header className="h-16 border-b border-white/5 bg-[#111412]/80 backdrop-blur-md px-6 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <span className="font-headline text-lg font-bold text-white tracking-wide uppercase">
              Pitches & Facilities
            </span>
            <span className="text-xs font-mono text-[#8e9379] bg-white/5 px-2 py-0.5 rounded">
              Africa/Algiers (UTC+1)
            </span>
          </div>

          <Link
            href="/pitches/new"
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#c3f400] px-4 py-2 text-xs font-headline font-bold uppercase tracking-wider text-[#161e00] shadow hover:bg-[#abd600] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            + Add New Pitch
          </Link>
        </header>

        <div className="p-4 md:p-8 max-w-7xl w-full mx-auto space-y-8">
          <div className="border-b border-white/10 pb-4">
            <h1 className="text-2xl font-headline font-bold uppercase tracking-wider text-white">
              My Pitches
            </h1>
            <p className="text-sm text-[#c4c9ac] mt-1">
              Manage your sports facilities, configure availability slots, and set pricing.
            </p>
          </div>

          {isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6" aria-busy="true" aria-label="Loading pitches">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-64 animate-pulse rounded-2xl bg-white/5 border border-white/10"
                />
              ))}
            </div>
          ) : error ? (
            <div role="alert" aria-live="polite" className="rounded-xl border border-red-500/20 bg-red-500/10 p-6 text-center text-red-400 space-y-3">
              <p className="text-sm font-semibold">Failed to load pitches. Please try again.</p>
              <button
                type="button"
                onClick={() => void refetch()}
                className="min-h-[44px] px-4 py-2 bg-red-600 hover:bg-red-500 text-white rounded-lg text-xs font-bold uppercase tracking-wider transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white inline-flex items-center justify-center"
              >
                Retry Request
              </button>
            </div>
          ) : !pitches || pitches.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-white/10 bg-[#111412] p-12 text-center">
              <div className="text-4xl mb-3" aria-hidden="true">🏟️</div>
              <h2 className="text-lg font-headline font-bold uppercase tracking-wider text-white">
                No Pitches Registered Yet
              </h2>
              <p className="text-sm text-[#c4c9ac] mt-1 max-w-sm mb-6">
                Get started by adding your first football pitch facility to host teams and matches.
              </p>
              <Link
                href="/pitches/new"
                className="min-h-[44px] inline-flex items-center justify-center rounded-lg bg-[#c3f400] px-5 py-2.5 text-xs font-headline font-bold uppercase tracking-wider text-[#161e00] shadow hover:bg-[#abd600] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                Create Your First Pitch
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {pitches.map((pitch) => {
                const hasActiveGameOptions = (pitch.supportedFormats?.length ?? 0) > 0;
                const isVisibleToPlayers = pitch.isActive && hasActiveGameOptions;

                return (
                  <div
                    key={pitch.id}
                    className="group flex flex-col justify-between rounded-xl border border-white/10 bg-[#141C14] p-6 shadow-sm hover:border-[#c3f400]/40 transition-all duration-200"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 mb-3">
                        <h2 className="text-lg font-headline font-bold uppercase tracking-wider text-white group-hover:text-[#c3f400] transition-colors">
                          {pitch.name}
                        </h2>

                        {isVisibleToPlayers ? (
                          <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-mono font-bold uppercase tracking-wider bg-[#00fd93]/15 text-[#00fd93] border border-[#00fd93]/30">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#00fd93]" />
                            Visible
                          </span>
                        ) : !pitch.isActive ? (
                          <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-mono font-bold uppercase tracking-wider bg-white/5 text-[#8e9379] border border-white/10">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#8e9379]" />
                            Inactive
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-mono font-bold uppercase tracking-wider bg-amber-500/15 text-amber-400 border border-amber-500/30">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                            No Options
                          </span>
                        )}
                      </div>

                      {/* Explicit visibility explanation line */}
                      <div className="text-[11px] font-mono mb-3">
                        {isVisibleToPlayers ? (
                          <span className="text-[#00fd93]">✓ Players can see & book this pitch</span>
                        ) : !pitch.isActive ? (
                          <span className="text-[#8e9379]">✕ Hidden: Pitch is deactivated</span>
                        ) : (
                          <span className="text-amber-400">✕ Hidden: Needs at least 1 active Game Option</span>
                        )}
                      </div>

                      <p className="text-xs text-[#c4c9ac] mb-4 flex items-center gap-1">
                        <span aria-hidden="true">📍</span> {pitch.address}, {pitch.city}
                      </p>

                      <div className="flex flex-wrap gap-2 mb-4">
                        {pitch.supportedFormats && pitch.supportedFormats.length > 0 ? (
                          pitch.supportedFormats.map((fmt) => (
                            <span key={fmt} className="rounded bg-white/5 px-2 py-0.5 text-xs font-mono text-[#c4c9ac]">
                              {fmt.replace(/_/g, " ")}
                            </span>
                          ))
                        ) : (
                          <span className="rounded bg-white/5 px-2 py-0.5 text-xs font-mono text-[#8e9379]">
                            No Game Options
                          </span>
                        )}
                        <span className="rounded bg-white/5 px-2 py-0.5 text-xs font-mono text-[#c4c9ac]">
                          {pitch.surface.replace(/_/g, " ")}
                        </span>
                      </div>

                      {pitch.description && (
                        <p className="text-xs text-[#c4c9ac] line-clamp-2 mb-4">
                          {pitch.description}
                        </p>
                      )}
                    </div>

                    <div className="pt-4 border-t border-white/10 flex items-center justify-between">
                      <div>
                        <span className="text-base font-bold font-mono text-[#00fd93]">
                          {pitch.fromPrice ? `from ${formatPitchPrice(pitch.fromPrice)}` : "No Game Options"}
                        </span>
                      </div>

                      <Link
                        href={`/pitches/${pitch.id}`}
                        className="min-h-[44px] inline-flex items-center justify-center rounded-lg bg-white/10 px-4 py-2 text-xs font-headline font-bold uppercase tracking-wider text-white hover:bg-[#c3f400] hover:text-[#161e00] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
                      >
                        Manage Pitch →
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
