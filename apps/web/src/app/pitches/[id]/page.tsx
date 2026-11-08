"use client";

import { use, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import type { PitchDetail } from "@footconnect/shared";
import { formatPitchPrice } from "@footconnect/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { OwnerNavigation } from "@/components/navigation/OwnerNavigation";
import { PitchBookingSettingsEditor } from "@/components/pitches/PitchBookingSettingsEditor";
import { PitchDetailsEditor } from "@/components/pitches/PitchDetailsEditor";
import { PitchGameOptionsEditor } from "@/components/pitches/PitchGameOptionsEditor";
import { PitchOperatingHoursAndClosures } from "@/components/pitches/PitchOperatingHoursAndClosures";

type PitchTab = "details" | "game-options" | "operating-hours-closures" | "booking-settings";

export default function PitchDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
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
      <div className="flex min-h-screen bg-[#0A0F0A] bg-grid-pattern">
        <OwnerNavigation />
        <main id="main-content" className="flex-1 md:pl-64 flex items-center justify-center p-12 text-[#c4c9ac]" aria-busy="true">
          <span>Loading pitch details...</span>
        </main>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-screen bg-[#0A0F0A] bg-grid-pattern">
        <main id="main-content" className="flex flex-1 flex-col items-center justify-center p-12 text-center min-h-[60vh]">
          <h1 className="text-xl font-headline font-bold uppercase tracking-wider text-white mb-2">
            Sign In Required
          </h1>
          <p className="text-xs text-[#c4c9ac] mb-6">
            Please sign in to manage this sports facility.
          </p>
          <Link
            href="/login"
            className="min-h-[44px] inline-flex items-center justify-center rounded-lg bg-[#c3f400] px-6 py-2.5 font-headline font-bold uppercase tracking-wider text-[#161e00] hover:bg-[#abd600] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            Sign In
          </Link>
        </main>
      </div>
    );
  }

  if (error || !pitch) {
    return (
      <div className="flex min-h-screen bg-[#0A0F0A] bg-grid-pattern">
        <OwnerNavigation />
        <main id="main-content" className="flex-1 md:pl-64 flex flex-col items-center justify-center p-12 text-center space-y-4">
          <h2 className="text-xl font-headline font-bold uppercase tracking-wider text-red-400">
            Pitch not found
          </h2>
          <p className="text-xs text-[#c4c9ac] max-w-md">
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
              className="min-h-[44px] inline-flex items-center justify-center rounded-lg bg-[#c3f400] px-4 py-2 text-xs font-headline font-bold uppercase tracking-wider text-[#161e00] hover:bg-[#abd600] transition-colors"
            >
              Back to Pitches
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const isOwner = user.id === pitch.ownerId || user.roles?.includes("ADMIN");
  const hasActiveGameOptions = (pitch.supportedFormats?.length ?? 0) > 0;
  const isVisibleToPlayers = pitch.isActive && hasActiveGameOptions;

  const tabs: { id: PitchTab; label: string; icon: string }[] = [
    { id: "details", label: "Details", icon: "📋" },
    { id: "game-options", label: "Game Options", icon: "⚽" },
    { id: "operating-hours-closures", label: "Operating Hours & Closures", icon: "⏱️" },
    { id: "booking-settings", label: "Booking Settings", icon: "⚙️" },
  ];

  return (
    <div className="flex min-h-screen bg-[#0A0F0A] bg-grid-pattern">
      <OwnerNavigation />

      <main id="main-content" className="flex-1 md:pl-64 flex flex-col min-h-screen pb-20 md:pb-8">
        {/* Top Sticky Header */}
        <header className="h-16 border-b border-white/5 bg-[#111412]/80 backdrop-blur-md px-6 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-2 text-xs font-mono text-[#c4c9ac]">
            <Link href="/pitches" className="hover:text-white transition-colors">
              Pitches
            </Link>
            <span>/</span>
            <span className="text-white font-bold">{pitch.name}</span>
          </div>

          <Link
            href="/pitches"
            className="min-h-[44px] inline-flex items-center gap-1.5 text-xs font-headline font-semibold uppercase tracking-wider text-[#c4c9ac] hover:text-white transition-colors"
          >
            ← Back to List
          </Link>
        </header>

        {/* Content Container */}
        <div className="p-4 md:p-8 max-w-6xl w-full mx-auto space-y-6">
          {/* Pitch Summary Banner */}
          <div className="rounded-xl border border-white/10 bg-[#141C14] p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-3">
                  <h1 className="text-2xl font-headline font-bold uppercase tracking-wider text-white">
                    {pitch.name}
                  </h1>

                  {/* Visibility Status Badge */}
                  {isVisibleToPlayers ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-mono font-bold uppercase tracking-wider bg-[#00fd93]/15 text-[#00fd93] border border-[#00fd93]/30">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#00fd93]" />
                      Visible to Players
                    </span>
                  ) : !pitch.isActive ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-mono font-bold uppercase tracking-wider bg-white/5 text-[#8e9379] border border-white/10">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#8e9379]" />
                      Hidden (Pitch Inactive)
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-mono font-bold uppercase tracking-wider bg-amber-500/15 text-amber-400 border border-amber-500/30">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                      Hidden (No active Game Options)
                    </span>
                  )}
                </div>

                <p className="text-xs text-[#c4c9ac] mt-1.5 flex items-center gap-2 flex-wrap">
                  <span>📍 {pitch.address}, {pitch.city}</span>
                  <span>·</span>
                  <span className="font-mono text-[#00fd93]">
                    {pitch.fromPrice ? `from ${formatPitchPrice(pitch.fromPrice)}` : "No Game Options"}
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
                        ? "text-[#c3f400] border-[#c3f400] bg-white/[0.03]"
                        : "text-[#c4c9ac] border-transparent hover:text-white hover:border-white/20"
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
      </main>
    </div>
  );
}
