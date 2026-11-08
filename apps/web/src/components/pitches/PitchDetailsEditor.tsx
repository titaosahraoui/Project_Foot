"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { PitchDetail, PitchSurface, UpdatePitchInput } from "@footconnect/shared";
import { api } from "@/lib/api";

const AMENITY_OPTIONS = [
  "SHOWERS",
  "LIGHTING",
  "PARKING",
  "LOCKERS",
  "CHANGING_ROOMS",
  "WIFI",
  "CAFE",
];

interface PitchDetailsEditorProps {
  pitch: PitchDetail;
  onUpdated?: () => void;
}

export function PitchDetailsEditor({ pitch, onUpdated }: PitchDetailsEditorProps) {
  const queryClient = useQueryClient();

  const [name, setName] = useState(pitch.name);
  const [description, setDescription] = useState(pitch.description ?? "");
  const [address, setAddress] = useState(pitch.address);
  const [city, setCity] = useState(pitch.city);
  const [lat, setLat] = useState(pitch.lat.toString());
  const [lng, setLng] = useState(pitch.lng.toString());
  const [surface, setSurface] = useState<PitchSurface>(pitch.surface);
  const [isActive, setIsActive] = useState(pitch.isActive);
  const [selectedAmenities, setSelectedAmenities] = useState<string[]>(pitch.amenities ?? []);

  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const toggleAmenity = (amenity: string) => {
    setSelectedAmenities((prev) =>
      prev.includes(amenity) ? prev.filter((a) => a !== amenity) : [...prev, amenity],
    );
  };

  const updateMutation = useMutation({
    mutationFn: async (input: UpdatePitchInput) => {
      return api.updatePitch(pitch.id, input);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["pitch", pitch.id] });
      void queryClient.invalidateQueries({ queryKey: ["my-pitches"] });
      setErrorMessage(null);
      setSuccessMessage("Pitch details updated successfully.");
      setTimeout(() => setSuccessMessage(null), 4000);
      onUpdated?.();
    },
    onError: (err: Error) => {
      setErrorMessage(err.message || "Failed to update pitch details.");
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const parsedLat = parseFloat(lat);
    const parsedLng = parseFloat(lng);
    if (isNaN(parsedLat) || parsedLat < -90 || parsedLat > 90) {
      setErrorMessage("Latitude must be between -90 and 90.");
      return;
    }
    if (isNaN(parsedLng) || parsedLng < -180 || parsedLng > 180) {
      setErrorMessage("Longitude must be between -180 and 180.");
      return;
    }

    updateMutation.mutate({
      name: name.trim(),
      description: description.trim() || undefined,
      address: address.trim(),
      city: city.trim(),
      lat: parsedLat,
      lng: parsedLng,
      surface,
      amenities: selectedAmenities,
      isActive,
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-headline font-bold uppercase tracking-wider text-white">
          Pitch Information & Location
        </h2>
        <p className="text-xs text-[#c4c9ac] mt-1">
          Update the public description, surface, coordinates, and general availability of this facility.
        </p>
      </div>

      {successMessage && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-[#00fd93]/30 bg-[#00fd93]/10 p-4 text-xs font-semibold text-[#00fd93]"
        >
          ✓ {successMessage}
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          aria-live="polite"
          className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-xs font-semibold text-red-400"
        >
          {errorMessage}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="rounded-xl border border-white/10 bg-[#111412] p-5 space-y-4">
          {/* Active status toggle */}
          <div className="flex items-center justify-between pb-4 border-b border-white/10">
            <div>
              <span className="text-sm font-headline font-bold uppercase tracking-wide text-white block">
                Pitch Status
              </span>
              <p className="text-xs text-[#c4c9ac] mt-0.5">
                When inactive, this pitch is closed and hidden from all players regardless of Game Options.
              </p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-white/10 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#c3f400]"></div>
              <span className="ml-3 text-xs font-mono font-bold text-white">
                {isActive ? "ACTIVE" : "INACTIVE"}
              </span>
            </label>
          </div>

          <div>
            <label htmlFor="pitch-edit-name" className="block text-xs font-mono uppercase tracking-wider text-[#c4c9ac] mb-1">
              Pitch Name *
            </label>
            <input
              id="pitch-edit-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="min-h-[44px] w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-white placeholder-[#8e9379] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
            />
          </div>

          <div>
            <label htmlFor="pitch-edit-description" className="block text-xs font-mono uppercase tracking-wider text-[#c4c9ac] mb-1">
              Description
            </label>
            <textarea
              id="pitch-edit-description"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Turf details, lighting, facilities..."
              className="w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-white placeholder-[#8e9379] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="pitch-edit-address" className="block text-xs font-mono uppercase tracking-wider text-[#c4c9ac] mb-1">
                Address *
              </label>
              <input
                id="pitch-edit-address"
                type="text"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
              />
            </div>

            <div>
              <label htmlFor="pitch-edit-city" className="block text-xs font-mono uppercase tracking-wider text-[#c4c9ac] mb-1">
                City *
              </label>
              <input
                id="pitch-edit-city"
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="pitch-edit-lat" className="block text-xs font-mono uppercase tracking-wider text-[#c4c9ac] mb-1">
                Latitude *
              </label>
              <input
                id="pitch-edit-lat"
                type="number"
                step="any"
                required
                value={lat}
                onChange={(e) => setLat(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
              />
            </div>

            <div>
              <label htmlFor="pitch-edit-lng" className="block text-xs font-mono uppercase tracking-wider text-[#c4c9ac] mb-1">
                Longitude *
              </label>
              <input
                id="pitch-edit-lng"
                type="number"
                step="any"
                required
                value={lng}
                onChange={(e) => setLng(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
              />
            </div>

            <div>
              <label htmlFor="pitch-edit-surface" className="block text-xs font-mono uppercase tracking-wider text-[#c4c9ac] mb-1">
                Surface *
              </label>
              <select
                id="pitch-edit-surface"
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

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={updateMutation.isPending}
            className="min-h-[44px] rounded-lg bg-[#c3f400] px-6 py-2.5 text-xs font-headline font-bold uppercase tracking-wider text-[#161e00] shadow hover:bg-[#abd600] transition-all disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            {updateMutation.isPending ? "Saving Changes..." : "Save Pitch Details"}
          </button>
        </div>
      </form>
    </div>
  );
}
