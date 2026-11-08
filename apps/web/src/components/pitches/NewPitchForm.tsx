"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { MatchFormat, PitchSurface } from "@footconnect/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import {
  AMENITY_OPTIONS,
  BUFFER_OPTIONS,
  LEAD_TIME_OPTIONS,
} from "./pitch-constants";

interface GameOptionRow {
  id: string;
  format: MatchFormat;
  durationMinutes: number;
  priceDzd: string;
}

export function NewPitchForm() {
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

  // Multiple Game Options at creation
  const [gameOptions, setGameOptions] = useState<GameOptionRow[]>([
    { id: "1", format: "SEVEN_A_SIDE", durationMinutes: 60, priceDzd: "4000" },
  ]);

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

  const handleAddOption = () => {
    setGameOptions((prev) => [
      ...prev,
      {
        id: Math.random().toString(),
        format: "FIVE_A_SIDE",
        durationMinutes: 60,
        priceDzd: "3000",
      },
    ]);
  };

  const handleRemoveOption = (id: string) => {
    if (gameOptions.length <= 1) return;
    setGameOptions((prev) => prev.filter((o) => o.id !== id));
  };

  const handleOptionChange = <K extends keyof Omit<GameOptionRow, "id">>(
    id: string,
    field: K,
    value: GameOptionRow[K],
  ) => {
    setGameOptions((prev) =>
      prev.map((o) => (o.id === id ? { ...o, [field]: value } : o)),
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const parsedLat = parseFloat(lat);
      const parsedLng = parseFloat(lng);
      if (isNaN(parsedLat) || isNaN(parsedLng)) {
        throw new Error("Latitude and Longitude must be valid numbers.");
      }

      const formattedOptions = gameOptions.map((opt) => {
        const major = parseFloat(opt.priceDzd) || 0;
        if (major <= 0) {
          throw new Error("All Game Option prices must be greater than zero.");
        }
        return {
          format: opt.format,
          durationMinutes: opt.durationMinutes,
          price: { amountMinor: Math.round(major * 100), currency: "DZD" as const },
        };
      });

      const pitch = await api.createPitch({
        name: name.trim(),
        description: description.trim() || undefined,
        address: address.trim(),
        city: city.trim(),
        lat: parsedLat,
        lng: parsedLng,
        surface,
        bufferMinutes,
        leadTimeMinutes,
        gameOptions: formattedOptions,
        amenities: selectedAmenities,
        photos: [],
      });

      router.push(`/pitches/${pitch.id}`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to create Pitch.");
    } finally {
      setLoading(false);
    }
  };

  if (authLoading) {
    return (
      <div className="flex items-center justify-center p-12 text-on-surface-variant" aria-busy="true">
        <span>Loading session...</span>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-center min-h-[50vh]">
        <h1 className="text-xl font-headline font-bold uppercase tracking-wider text-white mb-2">
          Sign In Required
        </h1>
        <p className="text-xs text-on-surface-variant mb-6">
          You must be logged in as a Pitch Owner to create a Pitch.
        </p>
        <Link
          href="/login"
          className="min-h-[44px] inline-flex items-center justify-center rounded-lg bg-brand px-6 py-2.5 font-headline font-bold uppercase tracking-wider text-on-brand hover:bg-brand-press transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          Sign In
        </Link>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-8 max-w-3xl w-full mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-headline font-bold uppercase tracking-wider text-white">
          Add New Pitch
        </h1>
        <p className="text-xs text-on-surface-variant mt-1">
          Create a Pitch profile, configure booking rules (Buffer and Lead Time), and set your initial Game Options.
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
        {/* Section 1: Pitch Details */}
        <div className="rounded-xl border border-white/10 bg-surface p-5 space-y-4">
          <h2 className="text-sm font-headline font-bold uppercase tracking-wider text-white border-b border-white/10 pb-2">
            1. Pitch Details
          </h2>

          <div>
            <label htmlFor="pitch-name-input" className="block text-xs font-mono uppercase tracking-wider text-on-surface-variant mb-1">
              Pitch Name *
            </label>
            <input
              id="pitch-name-input"
              type="text"
              required
              placeholder="e.g. Stade El Biar (Algiers)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="min-h-[44px] w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-white placeholder-outline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            />
          </div>

          <div>
            <label htmlFor="pitch-desc-input" className="block text-xs font-mono uppercase tracking-wider text-on-surface-variant mb-1">
              Description
            </label>
            <textarea
              id="pitch-desc-input"
              rows={3}
              placeholder="Turf quality, floodlights, changeover notes..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-white placeholder-outline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="pitch-address-input" className="block text-xs font-mono uppercase tracking-wider text-on-surface-variant mb-1">
                Address *
              </label>
              <input
                id="pitch-address-input"
                type="text"
                required
                placeholder="e.g. Route de Chéraga"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              />
            </div>

            <div>
              <label htmlFor="pitch-city-input" className="block text-xs font-mono uppercase tracking-wider text-on-surface-variant mb-1">
                City *
              </label>
              <input
                id="pitch-city-input"
                type="text"
                required
                placeholder="e.g. Algiers"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="pitch-lat-input" className="block text-xs font-mono uppercase tracking-wider text-on-surface-variant mb-1">
                Latitude *
              </label>
              <input
                id="pitch-lat-input"
                type="number"
                step="any"
                required
                value={lat}
                onChange={(e) => setLat(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              />
            </div>

            <div>
              <label htmlFor="pitch-lng-input" className="block text-xs font-mono uppercase tracking-wider text-on-surface-variant mb-1">
                Longitude *
              </label>
              <input
                id="pitch-lng-input"
                type="number"
                step="any"
                required
                value={lng}
                onChange={(e) => setLng(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              />
            </div>

            <div>
              <label htmlFor="pitch-surface-select" className="block text-xs font-mono uppercase tracking-wider text-on-surface-variant mb-1">
                Surface *
              </label>
              <select
                id="pitch-surface-select"
                value={surface}
                onChange={(e) => setSurface(e.target.value as PitchSurface)}
                className="min-h-[44px] w-full rounded-lg border border-white/10 bg-on-brand/60 px-4 py-2.5 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                <option value="ARTIFICIAL_TURF">Artificial Turf</option>
                <option value="NATURAL_GRASS">Natural Grass</option>
                <option value="INDOOR_PARQUET">Indoor Parquet</option>
                <option value="CONCRETE">Concrete</option>
              </select>
            </div>
          </div>

          <div>
            <span className="block text-xs font-mono uppercase tracking-wider text-on-surface-variant mb-2">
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
                    className={`min-h-[44px] rounded-lg px-3.5 py-2 text-xs font-headline font-semibold uppercase tracking-wider border transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand flex items-center justify-center ${
                      isSelected
                        ? "bg-brand text-on-brand border-brand"
                        : "bg-white/5 text-on-surface-variant border-white/10 hover:border-white/20"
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
        <div className="rounded-xl border border-white/10 bg-surface p-5 space-y-4">
          <h2 className="text-sm font-headline font-bold uppercase tracking-wider text-white border-b border-white/10 pb-2">
            2. Booking Settings (Buffer & Lead Time)
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="new-pitch-buffer" className="block text-xs font-mono uppercase tracking-wider text-on-surface-variant">
                  Changeover Buffer *
                </label>
                <span className="text-[10px] font-mono text-outline">Default: 0 min</span>
              </div>
              <select
                id="new-pitch-buffer"
                value={bufferMinutes}
                onChange={(e) => setBufferMinutes(Number(e.target.value))}
                className="min-h-[44px] w-full rounded-lg border border-white/10 bg-on-brand/60 px-4 py-2.5 text-xs text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                {BUFFER_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-outline mt-1">
                Turnaround gap reserved after each Booking before next kickoff.
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="new-pitch-lead-time" className="block text-xs font-mono uppercase tracking-wider text-on-surface-variant">
                  Booking Lead Time *
                </label>
                <span className="text-[10px] font-mono text-outline">Default: 120 min</span>
              </div>
              <select
                id="new-pitch-lead-time"
                value={leadTimeMinutes}
                onChange={(e) => setLeadTimeMinutes(Number(e.target.value))}
                className="min-h-[44px] w-full rounded-lg border border-white/10 bg-on-brand/60 px-4 py-2.5 text-xs text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                {LEAD_TIME_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-outline mt-1">
                Advance notice before kickoff to confirm requests.
              </p>
            </div>
          </div>
        </div>

        {/* Section 3: Initial Game Options */}
        <div className="rounded-xl border border-white/10 bg-surface p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-white/10 pb-2">
            <div>
              <h2 className="text-sm font-headline font-bold uppercase tracking-wider text-white">
                3. Game Options
              </h2>
              <p className="text-xs text-on-surface-variant mt-0.5">
                Each Pitch needs at least one Game Option to be visible to Players. You can add multiple options now or later.
              </p>
            </div>

            <button
              type="button"
              onClick={handleAddOption}
              className="min-h-[44px] rounded-lg border border-brand/30 bg-brand/10 px-3 py-1.5 text-xs font-headline font-bold uppercase tracking-wider text-brand hover:bg-brand/20 transition-colors"
            >
              + Add Option
            </button>
          </div>

          <div className="space-y-3">
            {gameOptions.map((opt, idx) => (
              <div
                key={opt.id}
                className="p-3.5 rounded-lg border border-white/10 bg-white/[0.02] space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-bold text-white uppercase tracking-wider">
                    Option {idx + 1}
                  </span>
                  {gameOptions.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveOption(opt.id)}
                      className="text-xs font-mono text-red-400 hover:text-red-300"
                    >
                      Remove ✕
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label htmlFor={`opt-fmt-${opt.id}`} className="block text-[11px] font-mono uppercase tracking-wider text-on-surface-variant mb-1">
                      Format *
                    </label>
                    <select
                      id={`opt-fmt-${opt.id}`}
                      value={opt.format}
                      onChange={(e) => handleOptionChange(opt.id, "format", e.target.value as MatchFormat)}
                      className="min-h-[44px] w-full rounded-lg border border-white/10 bg-on-brand/60 px-3 py-2 text-xs text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                    >
                      <option value="FIVE_A_SIDE">5-a-side (5v5)</option>
                      <option value="SEVEN_A_SIDE">7-a-side (7v7)</option>
                      <option value="ELEVEN_A_SIDE">11-a-side (11v11)</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor={`opt-dur-${opt.id}`} className="block text-[11px] font-mono uppercase tracking-wider text-on-surface-variant mb-1">
                      Duration *
                    </label>
                    <select
                      id={`opt-dur-${opt.id}`}
                      value={opt.durationMinutes}
                      onChange={(e) => handleOptionChange(opt.id, "durationMinutes", Number(e.target.value))}
                      className="min-h-[44px] w-full rounded-lg border border-white/10 bg-on-brand/60 px-3 py-2 text-xs text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                    >
                      {[30, 60, 90, 120, 150, 180].map((m) => (
                        <option key={m} value={m}>
                          {m} min
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor={`opt-price-${opt.id}`} className="block text-[11px] font-mono uppercase tracking-wider text-on-surface-variant mb-1">
                      Price (DZD) *
                    </label>
                    <input
                      id={`opt-price-${opt.id}`}
                      type="number"
                      min="0"
                      step="100"
                      required
                      placeholder="4000"
                      value={opt.priceDzd}
                      onChange={(e) => handleOptionChange(opt.id, "priceDzd", e.target.value)}
                      className="min-h-[44px] w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-mono text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="min-h-[44px] w-full rounded-lg bg-brand py-3 text-xs font-headline font-bold uppercase tracking-wider text-on-brand shadow hover:bg-brand-press transition-all disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white flex items-center justify-center"
        >
          {loading ? "Creating Pitch..." : "Create Pitch"}
        </button>
      </form>
    </div>
  );
}
