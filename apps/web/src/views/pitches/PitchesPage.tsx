"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import type { Pitch } from "@footconnect/shared";
import { formatMoney } from "@/lib/format-money";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { OwnerShell } from "@/components/navigation/OwnerShell";
import { PitchVisibilityBadge } from "@/components/pitches/PitchVisibilityBadge";

export function PitchesPage() {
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
        <p className="text-gray-400 text-sm">Please sign in to manage your Pitches and Game Options.</p>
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
    <OwnerShell>
        <header className="h-16 border-b border-white/5 bg-surface/80 backdrop-blur-md px-6 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <span className="font-headline text-lg font-bold text-white tracking-wide uppercase">
              Pitches
            </span>
            <span className="text-xs font-mono text-outline bg-white/5 px-2 py-0.5 rounded">
              Africa/Algiers (UTC+1)
            </span>
          </div>

          <Link
            href="/pitches/new"
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2 text-xs font-headline font-bold uppercase tracking-wider text-on-brand shadow hover:bg-brand-press transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            + Add New Pitch
          </Link>
        </header>

        <div className="p-4 md:p-8 max-w-7xl w-full mx-auto space-y-8">
          <div className="border-b border-white/10 pb-4">
            <h1 className="text-2xl font-headline font-bold uppercase tracking-wider text-white">
              My Pitches
            </h1>
            <p className="text-sm text-on-surface-variant mt-1">
              Manage your Pitches, Game Options, Operating Hours and Booking settings.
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
            <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-white/10 bg-surface p-12 text-center">
              <div className="text-4xl mb-3" aria-hidden="true">🏟️</div>
              <h2 className="text-lg font-headline font-bold uppercase tracking-wider text-white">
                No Pitches Registered Yet
              </h2>
              <p className="text-sm text-on-surface-variant mt-1 max-w-sm mb-6">
                Get started by adding your first Pitch to host teams and matches.
              </p>
              <Link
                href="/pitches/new"
                className="min-h-[44px] inline-flex items-center justify-center rounded-lg bg-brand px-5 py-2.5 text-xs font-headline font-bold uppercase tracking-wider text-on-brand shadow hover:bg-brand-press transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                Create Your First Pitch
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {pitches.map((pitch) => (
                <div
                  key={pitch.id}
                  className="group flex flex-col justify-between rounded-xl border border-white/10 bg-layer-1 p-6 shadow-sm hover:border-brand/40 transition-all duration-200"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-3">
                      <h2 className="text-lg font-headline font-bold uppercase tracking-wider text-white group-hover:text-brand transition-colors">
                        {pitch.name}
                      </h2>

                      <PitchVisibilityBadge
                        isActive={pitch.isActive}
                        supportedFormats={pitch.supportedFormats}
                      />
                    </div>

                    <PitchVisibilityBadge
                      isActive={pitch.isActive}
                      supportedFormats={pitch.supportedFormats}
                      showExplanation
                    />

                    <p className="text-xs text-on-surface-variant my-4 flex items-center gap-1">
                      <span aria-hidden="true">📍</span> {pitch.address}, {pitch.city}
                    </p>

                      <div className="flex flex-wrap gap-2 mb-4">
                        {pitch.supportedFormats && pitch.supportedFormats.length > 0 ? (
                          pitch.supportedFormats.map((fmt) => (
                            <span key={fmt} className="rounded bg-white/5 px-2 py-0.5 text-xs font-mono text-on-surface-variant">
                              {fmt.replace(/_/g, " ")}
                            </span>
                          ))
                        ) : (
                          <span className="rounded bg-white/5 px-2 py-0.5 text-xs font-mono text-outline">
                            No Game Options
                          </span>
                        )}
                        <span className="rounded bg-white/5 px-2 py-0.5 text-xs font-mono text-on-surface-variant">
                          {pitch.surface.replace(/_/g, " ")}
                        </span>
                      </div>

                      {pitch.description && (
                        <p className="text-xs text-on-surface-variant line-clamp-2 mb-4">
                          {pitch.description}
                        </p>
                      )}
                    </div>

                    <div className="pt-4 border-t border-white/10 flex items-center justify-between">
                      <div>
                        <span className="text-base font-bold font-mono text-success">
                          {pitch.fromPrice ? `from ${formatMoney(pitch.fromPrice)}` : "No Game Options"}
                        </span>
                      </div>

                      <Link
                        href={`/pitches/${pitch.id}`}
                        className="min-h-[44px] inline-flex items-center justify-center rounded-lg bg-white/10 px-4 py-2 text-xs font-headline font-bold uppercase tracking-wider text-white hover:bg-brand hover:text-on-brand transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                      >
                        Manage Pitch →
                      </Link>
                    </div>
                  </div>
                ))
              }
            </div>
          )}
        </div>
      </OwnerShell>
  );
}
