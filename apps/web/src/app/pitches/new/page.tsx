"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { MatchFormat, PitchSurface } from "@footconnect/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { OwnerNavigation } from "@/components/navigation/OwnerNavigation";

const AMENITY_OPTIONS = [
  "SHOWERS",
  "LIGHTING",
  "PARKING",
  "LOCKERS",
  "CHANGING_ROOMS",
  "WIFI",
  "CAFE",
];

const BUFFER_OPTIONS = [
  { value: 0, label: "0 minutes (No buffer — Default)" },
  { value: 5, label: "5 minutes" },
  { value: 10, label: "10 minutes" },
  { value: 15, label: "15 minutes" },
  { value: 20, label: "20 minutes" },
  { value: 25, label: "25 minutes" },
  { value: 30, label: "30 minutes" },
  { value: 45, label: "45 minutes" },
  { value: 60, label: "60 minutes (1 hour)" },
];

const LEAD_TIME_OPTIONS = [
  { value: 0, label: "0 minutes (Instant booking permitted)" },
  { value: 30, label: "30 minutes" },
  { value: 60, label: "60 minutes (1 hour)" },
  { value: 120, label: "120 minutes (2 hours — Default)" },
  { value: 180, label: "180 minutes (3 hours)" },
  { value: 240, label: "240 minutes (4 hours)" },
  { value: 360, label: "360 minutes (6 hours)" },
  { value: 720, label: "720 minutes (12 hours)" },
  { value: 1440, label: "1,440 minutes (24 hours)" },
  { value: 2880, label: "2,880 minutes (48 hours)" },
];

export default function NewPitchPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("Algiers");
  const [lat, setLat] = useState("36.7538");
  const [lng, setLng] = useState("3.0588");
  const [surface, setSurface] = useState<PitchSurface>("ARTIFICIAL_TURF");
  const [bufferMinutes, setBufferMinutes] = useState(0);
  const [leadTimeMinutes, setLeadTimeMinutes] = useState(120);

  // Initial Game Option
  const [format, setFormat] = useState<MatchFormat>("SEVEN_A_SIDE");
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [priceDzd, setPriceDzd] = useState("4000");

  const [selectedAmenities, setSelectedAmenities] = useState<string[]>([
    "SHOWERS",
    "LIGHTING",
    "PARKING",
  ]);

  const toggleAmenity = (amenity: string) => {
    setSelectedAmenities((prev) =>
      prev.includes(amenity) ? prev.filter((a) => a !== amenity) : [...prev, amenity],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const majorDzd = parseFloat(priceDzd) || 0;
      if (majorDzd <= 0) {
        throw new Error("Initial Game Option price must be greater than zero.");
      }

      const pitch = await api.createPitch({
        name: name.trim(),
        description: description.trim() || undefined,
        address: address.trim(),
        city: city.trim(),
        lat: parseFloat(lat),
        lng: parseFloat(lng),
        surface,
        bufferMinutes,
        leadTimeMinutes,
        gameOptions: [
          {
            format,
            durationMinutes,
            price: { amountMinor: Math.round(majorDzd * 100), currency: "DZD" },
          },
        ],
        amenities: selectedAmenities,
        photos: [],
      });

      router.push(`/pitches/${pitch.id}`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to create pitch.");
    } finally {
      setLoading(false);
    }
  };

  if (authLoading) {
    return (
      <div className="flex min-h-screen bg-[#0A0F0A] bg-grid-pattern">
        <OwnerNavigation />
        <main id="main-content" className="flex-1 md:pl-64 flex items-center justify-center p-12 text-[#c4c9ac]" aria-busy="true">
          <span>Loading session...</span>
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
            You must be logged in as a pitch owner to create a pitch.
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

  return (
    <div className="flex min-h-screen bg-[#0A0F0A] bg-grid-pattern">
      <OwnerNavigation />

      <main id="main-content" className="flex-1 md:pl-64 flex flex-col min-h-screen pb-20 md:pb-8">
        <header className="h-16 border-b border-white/5 bg-[#111412]/80 backdrop-blur-md px-6 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-2 text-xs font-mono text-[#c4c9ac]">
            <Link href="/pitches" className="hover:text-white transition-colors">
              Pitches
            </Link>
            <span>/</span>
            <span className="text-white font-bold">New Pitch</span>
          </div>

          <Link
            href="/pitches"
            className="min-h-[44px] inline-flex items-center gap-1.5 text-xs font-headline font-semibold uppercase tracking-wider text-[#c4c9ac] hover:text-white transition-colors"
          >
            Cancel
          </Link>
        </header>

        <div className="p-4 md:p-8 max-w-3xl w-full mx-auto space-y-6">
          <div>
            <h1 className="text-2xl font-headline font-bold uppercase tracking-wider text-white">
              Add New Football Pitch
            </h1>
            <p className="text-xs text-[#c4c9ac] mt-1">
              Create a pitch profile, configure initial booking rules, and set your first Game Option.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              aria-live="polite"
              className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-xs font-semibold text-red-400"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Section 1: Facility Details */}
            <div className="rounded-xl border border-white/10 bg-[#111412] p-5 space-y-4">
              <h2 className="text-sm font-headline font-bold uppercase tracking-wider text-white border-b border-white/10 pb-2">
                1. Facility Details
              </h2>

              <div>
                <label htmlFor="pitch-name-input" className="block text-xs font-mono uppercase tracking-wider text-[#c4c9ac] mb-1">
                  Pitch Name *
                </label>
                <input
                  id="pitch-name-input"
                  type="text"
                  required
                  placeholder="e.g. Arena Hub (Dely Ibrahim)"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="min-h-[44px] w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-white placeholder-[#8e9379] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
                />
              </div>

              <div>
                <label htmlFor="pitch-desc-input" className="block text-xs font-mono uppercase tracking-wider text-[#c4c9ac] mb-1">
                  Description
                </label>
                <textarea
                  id="pitch-desc-input"
                  rows={3}
                  placeholder="Turf quality, floodlights, changeover notes..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-white placeholder-[#8e9379] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="pitch-address-input" className="block text-xs font-mono uppercase tracking-wider text-[#c4c9ac] mb-1">
                    Address *
                  </label>
                  <input
                    id="pitch-address-input"
                    type="text"
                    required
                    placeholder="e.g. Route de Chéraga"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="min-h-[44px] w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
                  />
                </div>

                <div>
                  <label htmlFor="pitch-city-input" className="block text-xs font-mono uppercase tracking-wider text-[#c4c9ac] mb-1">
                    City *
                  </label>
                  <input
                    id="pitch-city-input"
                    type="text"
                    required
                    placeholder="e.g. Algiers"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="min-h-[44px] w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="pitch-lat-input" className="block text-xs font-mono uppercase tracking-wider text-[#c4c9ac] mb-1">
                    Latitude *
                  </label>
                  <input
                    id="pitch-lat-input"
                    type="number"
                    step="any"
                    required
                    value={lat}
                    onChange={(e) => setLat(e.target.value)}
                    className="min-h-[44px] w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
                  />
                </div>

                <div>
                  <label htmlFor="pitch-lng-input" className="block text-xs font-mono uppercase tracking-wider text-[#c4c9ac] mb-1">
                    Longitude *
                  </label>
                  <input
                    id="pitch-lng-input"
                    type="number"
                    step="any"
                    required
                    value={lng}
                    onChange={(e) => setLng(e.target.value)}
                    className="min-h-[44px] w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
                  />
                </div>

                <div>
                  <label htmlFor="pitch-surface-select" className="block text-xs font-mono uppercase tracking-wider text-[#c4c9ac] mb-1">
                    Surface *
                  </label>
                  <select
                    id="pitch-surface-select"
                    value={surface}
                    onChange={(e) => setSurface(e.target.value as PitchSurface)}
                    className="min-h-[44px] w-full rounded-lg border border-white/10 bg-[#161e00]/60 px-4 py-2.5 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
                  >
                    <option value="ARTIFICIAL_TURF">Artificial Turf</option>
                    <option value="NATURAL_GRASS">Natural Grass</option>
                    <option value="INDOOR_PARQUET">Indoor Parquet</option>
                    <option value="CONCRETE">Concrete</option>
                  </select>
                </div>
              </div>

              <div>
                <span className="block text-xs font-mono uppercase tracking-wider text-[#c4c9ac] mb-2">
                  Amenities
                </span>
                <div className="flex flex-wrap gap-2" role="group" aria-label="Pitch amenities selection">
                  {AMENITY_OPTIONS.map((amenity) => {
                    const isSelected = selectedAmenities.includes(amenity);
                    return (
                      <button
                        type="button"
                        key={amenity}
                        role="checkbox"
                        aria-checked={isSelected}
                        onClick={() => toggleAmenity(amenity)}
                        className={`min-h-[44px] rounded-lg px-3.5 py-2 text-xs font-headline font-semibold uppercase tracking-wider border transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400] flex items-center justify-center ${
                          isSelected
                            ? "bg-[#c3f400] text-[#161e00] border-[#c3f400]"
                            : "bg-white/5 text-[#c4c9ac] border-white/10 hover:border-white/20"
                        }`}
                      >
                        <span aria-hidden="true" className="mr-1.5">{isSelected ? "✓" : "+"}</span>
                        {amenity.replace(/_/g, " ")}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Section 2: Booking Settings (Buffer & Lead Time) */}
            <div className="rounded-xl border border-white/10 bg-[#111412] p-5 space-y-4">
              <h2 className="text-sm font-headline font-bold uppercase tracking-wider text-white border-b border-white/10 pb-2">
                2. Booking Settings (Buffer & Lead Time)
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="new-pitch-buffer" className="block text-xs font-mono uppercase tracking-wider text-[#c4c9ac]">
                      Changeover Buffer *
                    </label>
                    <span className="text-[10px] font-mono text-[#8e9379]">Default: 0 min</span>
                  </div>
                  <select
                    id="new-pitch-buffer"
                    value={bufferMinutes}
                    onChange={(e) => setBufferMinutes(Number(e.target.value))}
                    className="min-h-[44px] w-full rounded-lg border border-white/10 bg-[#161e00]/60 px-4 py-2.5 text-xs text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
                  >
                    {BUFFER_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-[#8e9379] mt-1">
                    Turnaround gap reserved after each booking.
                  </p>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="new-pitch-lead-time" className="block text-xs font-mono uppercase tracking-wider text-[#c4c9ac]">
                      Booking Lead Time *
                    </label>
                    <span className="text-[10px] font-mono text-[#8e9379]">Default: 120 min</span>
                  </div>
                  <select
                    id="new-pitch-lead-time"
                    value={leadTimeMinutes}
                    onChange={(e) => setLeadTimeMinutes(Number(e.target.value))}
                    className="min-h-[44px] w-full rounded-lg border border-white/10 bg-[#161e00]/60 px-4 py-2.5 text-xs text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
                  >
                    {LEAD_TIME_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-[#8e9379] mt-1">
                    Advance notice before kick-off to review requests.
                  </p>
                </div>
              </div>
            </div>

            {/* Section 3: First Game Option */}
            <div className="rounded-xl border border-white/10 bg-[#111412] p-5 space-y-4">
              <div className="border-b border-white/10 pb-2">
                <h2 className="text-sm font-headline font-bold uppercase tracking-wider text-white">
                  3. First Game Option
                </h2>
                <p className="text-xs text-[#c4c9ac] mt-0.5">
                  Every pitch must launch with at least one active Game Option. You can add more in the pitch editor anytime.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="pitch-format-select" className="block text-xs font-mono uppercase tracking-wider text-[#c4c9ac] mb-1">
                    Format *
                  </label>
                  <select
                    id="pitch-format-select"
                    value={format}
                    onChange={(e) => setFormat(e.target.value as MatchFormat)}
                    className="min-h-[44px] w-full rounded-lg border border-white/10 bg-[#161e00]/60 px-4 py-2.5 text-xs text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
                  >
                    <option value="FIVE_A_SIDE">5-a-side (5v5)</option>
                    <option value="SEVEN_A_SIDE">7-a-side (7v7)</option>
                    <option value="ELEVEN_A_SIDE">11-a-side (11v11)</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="pitch-duration-select" className="block text-xs font-mono uppercase tracking-wider text-[#c4c9ac] mb-1">
                    Duration *
                  </label>
                  <select
                    id="pitch-duration-select"
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                    className="min-h-[44px] w-full rounded-lg border border-white/10 bg-[#161e00]/60 px-4 py-2.5 text-xs text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
                  >
                    {[30, 60, 90, 120, 150, 180].map((m) => (
                      <option key={m} value={m}>
                        {m} min
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="pitch-rate-input" className="block text-xs font-mono uppercase tracking-wider text-[#c4c9ac] mb-1">
                    Price (DZD) *
                  </label>
                  <input
                    id="pitch-rate-input"
                    type="number"
                    min="0"
                    step="100"
                    required
                    placeholder="4000"
                    value={priceDzd}
                    onChange={(e) => setPriceDzd(e.target.value)}
                    className="min-h-[44px] w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-mono text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="min-h-[44px] w-full rounded-lg bg-[#c3f400] py-3 text-xs font-headline font-bold uppercase tracking-wider text-[#161e00] shadow hover:bg-[#abd600] transition-all disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white flex items-center justify-center"
            >
              {loading ? "Creating Pitch..." : "Create Pitch"}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
