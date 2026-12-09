import type { PitchSurface } from "@footconnect/shared";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { AMENITY_OPTIONS, SURFACE_OPTIONS, type PitchInfoForm } from "@/lib/pitchForm";
import { cn } from "@/lib/utils";
import { FIELD_LABEL_CLASS, SELECT_CLASS } from "./pitchFieldStyles";

interface PitchInfoFieldsProps {
  value: PitchInfoForm;
  onChange: (patch: Partial<PitchInfoForm>) => void;
  /** Prefixes the field ids, so each form's labels point at its own inputs. */
  idPrefix: string;
}

/** Name, description, address, city, coordinates, surface and amenities: shared by New Pitch and the Details tab. */
export function PitchInfoFields({ value, onChange, idPrefix }: PitchInfoFieldsProps) {
  const id = (field: string) => `${idPrefix}-${field}`;

  function toggleAmenity(amenity: string) {
    onChange({
      amenities: value.amenities.includes(amenity) ? value.amenities.filter((a) => a !== amenity) : [...value.amenities, amenity],
    });
  }

  return (
    <>
      <div>
        <label htmlFor={id("name")} className={FIELD_LABEL_CLASS}>
          Pitch Name *
        </label>
        <Input
          id={id("name")}
          required
          placeholder="e.g. Stade El Biar (Algiers)"
          value={value.name}
          onChange={(e) => onChange({ name: e.target.value })}
          className="h-11"
        />
      </div>

      <div>
        <label htmlFor={id("description")} className={FIELD_LABEL_CLASS}>
          Description
        </label>
        <Textarea
          id={id("description")}
          rows={3}
          placeholder="Turf quality, floodlights, changeover notes..."
          value={value.description}
          onChange={(e) => onChange({ description: e.target.value })}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div>
          <label htmlFor={id("address")} className={FIELD_LABEL_CLASS}>
            Address *
          </label>
          <Input
            id={id("address")}
            required
            placeholder="e.g. Route de Chéraga"
            value={value.address}
            onChange={(e) => onChange({ address: e.target.value })}
            className="h-11"
          />
        </div>
        <div>
          <label htmlFor={id("city")} className={FIELD_LABEL_CLASS}>
            City *
          </label>
          <Input
            id={id("city")}
            required
            placeholder="e.g. Algiers"
            value={value.city}
            onChange={(e) => onChange({ city: e.target.value })}
            className="h-11"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div>
          <label htmlFor={id("lat")} className={FIELD_LABEL_CLASS}>
            Latitude *
          </label>
          <Input
            id={id("lat")}
            type="number"
            step="any"
            required
            value={value.lat}
            onChange={(e) => onChange({ lat: e.target.value })}
            className="h-11"
          />
        </div>
        <div>
          <label htmlFor={id("lng")} className={FIELD_LABEL_CLASS}>
            Longitude *
          </label>
          <Input
            id={id("lng")}
            type="number"
            step="any"
            required
            value={value.lng}
            onChange={(e) => onChange({ lng: e.target.value })}
            className="h-11"
          />
        </div>
        <div>
          <label htmlFor={id("surface")} className={FIELD_LABEL_CLASS}>
            Surface *
          </label>
          <select
            id={id("surface")}
            value={value.surface}
            onChange={(e) => onChange({ surface: e.target.value as PitchSurface })}
            className={SELECT_CLASS}
          >
            {SURFACE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <span className={cn(FIELD_LABEL_CLASS, "mb-2")}>Amenities</span>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Amenities">
          {AMENITY_OPTIONS.map((amenity) => {
            const isSelected = value.amenities.includes(amenity);
            return (
              <button
                type="button"
                key={amenity}
                role="checkbox"
                aria-checked={isSelected}
                onClick={() => toggleAmenity(amenity)}
                className={cn(
                  "flex min-h-11 items-center justify-center rounded-lg border px-3.5 py-2 font-heading text-xs font-semibold tracking-wider uppercase transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                  isSelected
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-muted/40 text-muted-foreground hover:border-ring/40 hover:text-foreground",
                )}
              >
                <span aria-hidden="true" className="mr-1.5">
                  {isSelected ? "✓" : "+"}
                </span>
                {amenity.replace(/_/g, " ")}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}
