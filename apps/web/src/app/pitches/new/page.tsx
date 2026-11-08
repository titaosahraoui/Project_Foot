"use client";

import { useState } from "react";
import Link from "next/link";
import type { MatchFormat, PitchSurface } from "@footconnect/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

const AMENITY_OPTIONS = [
  "SHOWERS",
  "LIGHTING",
  "PARKING",
  "LOCKERS",
  "CHANGING_ROOMS",
  "WIFI",
  "CAFE",
];

export default function NewPitchPage() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("Algiers");
  const [lat, setLat] = useState("36.7538");
  const [lng, setLng] = useState("3.0588");
  const [surface, setSurface] = useState<PitchSurface>("ARTIFICIAL_TURF");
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
      const pitch = await api.createPitch({
        name,
        description: description || undefined,
        address,
        city,
        lat: parseFloat(lat),
        lng: parseFloat(lng),
        surface,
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

      window.location.href = `/pitches/${pitch.id}`;
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to create pitch.");
    } finally {
      setLoading(false);
    }
  };

  if (!user) {
    return (
      <main id="main-content" className="flex flex-1 flex-col items-center justify-center p-12 text-center min-h-[60vh]">
        <h1 className="text-xl font-bold text-white mb-2">Sign In Required</h1>
        <p className="text-gray-400 mb-6 text-sm">You must be logged in as a pitch owner to create a pitch.</p>
        <Link
          href="/login"
          className="min-h-[44px] inline-flex items-center justify-center rounded-lg bg-emerald-600 px-6 py-2.5 font-headline font-bold uppercase tracking-wider text-white hover:bg-emerald-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          Sign In
        </Link>
      </main>
    );
  }

  return (
    <main id="main-content" className="mx-auto max-w-2xl px-4 py-10">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">Create New Pitch</h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
            Add a new football pitch to list it for players and team challenges.
          </p>
        </div>
        <Link
          href="/pitches"
          className="min-h-[44px] inline-flex items-center text-sm font-semibold text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 p-2 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        >
          Cancel
        </Link>
      </div>

      {error && (
        <div
          role="alert"
          aria-live="polite"
          className="mb-6 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-600 dark:text-red-400 font-medium"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 p-6 space-y-4">
          <div>
            <label htmlFor="pitch-name-input" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
              Pitch Name *
            </label>
            <input
              id="pitch-name-input"
              name="name"
              type="text"
              required
              placeholder="e.g. Arena Hub (Dely Ibrahim)."
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent px-4 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            />
          </div>

          <div>
            <label htmlFor="pitch-desc-input" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
              Description
            </label>
            <textarea
              id="pitch-desc-input"
              name="description"
              rows={3}
              placeholder="Tell players about the turf quality, floodlights, parking, etc."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent px-4 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="pitch-address-input" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                Address *
              </label>
              <input
                id="pitch-address-input"
                name="address"
                type="text"
                required
                placeholder="e.g. Route de Chéraga."
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent px-4 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              />
            </div>

            <div>
              <label htmlFor="pitch-city-input" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                City *
              </label>
              <input
                id="pitch-city-input"
                name="city"
                type="text"
                required
                placeholder="e.g. Algiers."
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent px-4 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="pitch-lat-input" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                Latitude *
              </label>
              <input
                id="pitch-lat-input"
                name="lat"
                type="number"
                step="any"
                required
                value={lat}
                onChange={(e) => setLat(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent px-4 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              />
            </div>

            <div>
              <label htmlFor="pitch-lng-input" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                Longitude *
              </label>
              <input
                id="pitch-lng-input"
                name="lng"
                type="number"
                step="any"
                required
                value={lng}
                onChange={(e) => setLng(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent px-4 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="pitch-surface-select" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                Surface *
              </label>
              <select
                id="pitch-surface-select"
                name="surface"
                value={surface}
                onChange={(e) => setSurface(e.target.value as PitchSurface)}
                className="min-h-[44px] w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              >
                <option value="ARTIFICIAL_TURF">Artificial Turf</option>
                <option value="NATURAL_GRASS">Natural Grass</option>
                <option value="INDOOR_PARQUET">Indoor Parquet</option>
                <option value="CONCRETE">Concrete</option>
              </select>
            </div>

            <div>
              <label htmlFor="pitch-format-select" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                First Game Option: Format *
              </label>
              <select
                id="pitch-format-select"
                name="format"
                value={format}
                onChange={(e) => setFormat(e.target.value as MatchFormat)}
                className="min-h-[44px] w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              >
                <option value="FIVE_A_SIDE">5-a-side</option>
                <option value="SEVEN_A_SIDE">7-a-side</option>
                <option value="ELEVEN_A_SIDE">11-a-side</option>
              </select>
            </div>

            <div>
              <label htmlFor="pitch-duration-select" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                Duration *
              </label>
              <select
                id="pitch-duration-select"
                name="durationMinutes"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="min-h-[44px] w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              >
                {[30, 60, 90, 120, 150, 180].map((m) => (
                  <option key={m} value={m}>
                    {m} min
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="pitch-rate-input" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                Price (DZD) *
              </label>
              <input
                id="pitch-rate-input"
                name="priceDzd"
                type="number"
                min="0"
                step="100"
                required
                placeholder="4000."
                value={priceDzd}
                onChange={(e) => setPriceDzd(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-transparent px-4 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              />
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-2">
              Available Amenities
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
                    className={`min-h-[44px] rounded-xl px-4 py-2 text-xs font-semibold border transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 flex items-center justify-center ${
                      isSelected
                        ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
                        : "bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700 hover:border-zinc-400"
                    }`}
                  >
                    <span aria-hidden="true" className="mr-1">{isSelected ? "✓" : "+"}</span>
                    {amenity.replace("_", " ")}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="min-h-[44px] w-full rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white shadow-md hover:bg-emerald-500 transition-all disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white flex items-center justify-center uppercase tracking-wider"
        >
          {loading ? "Creating Pitch." : "Create Pitch"}
        </button>
      </form>
    </main>
  );
}
