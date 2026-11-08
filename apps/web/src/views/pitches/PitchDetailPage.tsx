"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import type { PitchDetail } from "@footconnect/shared";
import { formatMoney } from "@/lib/format-money";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { OwnerShell } from "@/components/navigation/OwnerShell";
import { PitchBookingSettingsEditor } from "@/components/pitches/PitchBookingSettingsEditor";
import { PitchDetailsEditor } from "@/components/pitches/PitchDetailsEditor";
import { PitchGameOptionsEditor } from "@/components/pitches/PitchGameOptionsEditor";
import { PitchOperatingHoursAndClosures } from "@/components/pitches/PitchOperatingHoursAndClosures";
import { PitchVisibilityBadge } from "@/components/pitches/PitchVisibilityBadge";

type PitchTab = "details" | "game-options" | "operating-hours-closures" | "booking-settings";

export function PitchDetailPage({ id }: { id: string }) {
  const { user, loading: authLoading } = useAuth();
  const searchParams = useSearchParams();

  const initialTab = (searchParams.get("tab") as PitchTab) || "details";
  const [activeTab, setActiveTab] = useState<PitchTab>(
    ["details", "game-options", "operating-hours-closures", "booking-settings"].includes(initialTab)
      ? initialTab
      : "details",
  );

  const {
    data: pitch,
    isLoading,
    error,
    refetch,
  } = useQuery<PitchDetail>({
    queryKey: ["pitch", id],
    queryFn: () => api.getPitch(id),
    enabled: !!user,
  });

  if (authLoading || isLoading) {
    return (
      <OwnerShell mainClassName="flex items-center justify-center p-12 text-on-surface-variant" busy>
          <span>Loading pitch details...</span>
        </OwnerShell>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-screen bg-layer-0 bg-grid-pattern">
        <main id="main-content" className="flex flex-1 flex-col items-center justify-center p-12 text-center min-h-[60vh]">
          <h1 className="text-xl font-headline font-bold uppercase tracking-wider text-white mb-2">
            Sign In Required
          </h1>
          <p className="text-xs text-on-surface-variant mb-6">
            Please sign in to manage this sports facility.
          </p>
          <Link
            href="/login"
            className="min-h-[44px] inline-flex items-center justify-center rounded-lg bg-brand px-6 py-2.5 font-headline font-bold uppercase tracking-wider text-on-brand hover:bg-brand-press transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            Sign In
          </Link>
        </main>
      </div>
    );
  }

  if (error || !pitch) {
    return (
      <OwnerShell mainClassName="flex flex-col items-center justify-center p-12 text-center space-y-4">
          <h2 className="text-xl font-headline font-bold uppercase tracking-wider text-red-400">
            Pitch not found
          </h2>
          <p className="text-xs text-on-surface-variant max-w-md">
            {error instanceof Error ? error.message : "Unable to retrieve pitch information."}
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => void refetch()}
              className="min-h-[44px] rounded-lg bg-white/10 px-4 py-2 text-xs font-headline font-semibold uppercase tracking-wider text-white hover:bg-white/20 transition-colors"
            >
              Retry
            </button>
            <Link
              href="/pitches"
              className="min-h-[44px] inline-flex items-center justify-center rounded-lg bg-brand px-4 py-2 text-xs font-headline font-bold uppercase tracking-wider text-on-brand hover:bg-brand-press transition-colors"
            >
              Back to Pitches
            </Link>
          </div>
        </OwnerShell>
    );
  }

  const isOwner = user.id === pitch.ownerId || user.roles?.includes("ADMIN");

  const tabs: { id: PitchTab; label: string; icon: string }[] = [
    { id: "details", label: "Details", icon: "📋" },
    { id: "game-options", label: "Game Options", icon: "⚽" },
    { id: "operating-hours-closures", label: "Operating Hours & Closures", icon: "⏱️" },
    { id: "booking-settings", label: "Booking Settings", icon: "⚙️" },
  ];

  return (
    <OwnerShell>
        {/* Top Sticky Header */}
        <header className="h-16 border-b border-white/5 bg-surface/80 backdrop-blur-md px-6 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-2 text-xs font-mono text-on-surface-variant">
            <Link href="/pitches" className="hover:text-white transition-colors">
              Pitches
            </Link>
            <span>/</span>
            <span className="text-white font-bold">{pitch.name}</span>
          </div>

          <Link
            href="/pitches"
            className="min-h-[44px] inline-flex items-center gap-1.5 text-xs font-headline font-semibold uppercase tracking-wider text-on-surface-variant hover:text-white transition-colors"
          >
            ← Back to List
          </Link>
        </header>

        {/* Content Container */}
        <div className="p-4 md:p-8 max-w-6xl w-full mx-auto space-y-6">
          {/* Pitch Summary Banner */}
          <div className="rounded-xl border border-white/10 bg-layer-1 p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-3">
                  <h1 className="text-2xl font-headline font-bold uppercase tracking-wider text-white">
                    {pitch.name}
                  </h1>

                  <PitchVisibilityBadge
                    isActive={pitch.isActive}
                    supportedFormats={pitch.supportedFormats}
                  />
                </div>

                <p className="text-xs text-on-surface-variant mt-1.5 flex items-center gap-2 flex-wrap">
                  <span>📍 {pitch.address}, {pitch.city}</span>
                  <span>·</span>
                  <span className="font-mono text-success">
                    {pitch.fromPrice ? `from ${formatMoney(pitch.fromPrice)}` : "No Game Options"}
                  </span>
                  <span>·</span>
                  <span>
                    Supported:{" "}
                    {pitch.supportedFormats && pitch.supportedFormats.length > 0
                      ? pitch.supportedFormats.map((f) => f.replace(/_/g, " ")).join(", ")
                      : "None"}
                  </span>
                  <span>·</span>
                  <span>{pitch.surface.replace(/_/g, " ")}</span>
                </p>
              </div>
            </div>

            {/* Tab Navigation Strip */}
            <nav aria-label="Pitch management tabs" className="flex border-b border-white/10 gap-2 overflow-x-auto pt-2">
              {tabs.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`min-h-[44px] px-4 py-2 text-xs font-headline font-bold uppercase tracking-wider whitespace-nowrap transition-colors flex items-center gap-2 border-b-2 -mb-px ${
                      isActive
                        ? "text-brand border-brand bg-white/[0.03]"
                        : "text-on-surface-variant border-transparent hover:text-white hover:border-white/20"
                    }`}
                  >
                    <span>{tab.icon}</span>
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Active Tab View */}
          <div className="pt-2">
            {activeTab === "details" && (
              <PitchDetailsEditor pitch={pitch} onUpdated={() => void refetch()} />
            )}

            {activeTab === "game-options" && (
              <PitchGameOptionsEditor pitch={pitch} />
            )}

            {activeTab === "operating-hours-closures" && (
              <PitchOperatingHoursAndClosures pitch={pitch} isOwner={isOwner} />
            )}

            {activeTab === "booking-settings" && (
              <PitchBookingSettingsEditor pitch={pitch} onUpdated={() => void refetch()} />
            )}
          </div>
        </div>
      </OwnerShell>
  );
}
