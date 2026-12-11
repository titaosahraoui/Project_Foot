import { formatDzd } from "@/lib/formatMoney";
import { getFormatBadge } from "@/lib/formatPitch";
import { AMENITY_LABELS, parsePriceDzd, SURFACE_OPTIONS, type Amenity, type NewPitchForm } from "@/lib/pitchForm";

/** The New Pitch form as Players will see the Pitch, updated as the owner types. */
export function PitchPreviewCard({ form }: { form: NewPitchForm }) {
  const prices = form.gameOptions.map((row) => parsePriceDzd(row.priceDzd)).filter((p): p is number => p !== null && p > 0);
  const lowest = prices.length > 0 ? Math.min(...prices) : null;
  const formats = [...new Set(form.gameOptions.map((row) => row.format))];
  const ground = SURFACE_OPTIONS.find((o) => o.value === form.surface)?.label;
  const amenities = form.amenities.filter((a): a is Amenity => a in AMENITY_LABELS).map((a) => AMENITY_LABELS[a]);

  return (
    <section aria-labelledby="pitch-preview-heading" className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
      <h2 id="pitch-preview-heading" className="text-sm font-medium text-muted-foreground">
        How Players see it
      </h2>
      <div className="flex flex-col gap-1">
        <p className="truncate text-base font-semibold text-foreground">{form.name.trim() || "Your Pitch name"}</p>
        <p className="truncate text-sm text-muted-foreground">{form.city.trim() || "City"}</p>
        {lowest !== null && <p className="text-sm text-success tabular-nums">from {formatDzd(lowest * 100)}</p>}
      </div>
      <ul aria-label="Formats" className="flex flex-wrap gap-1.5">
        {formats.map((format) => (
          <li key={format} className="rounded-md border border-border px-2 py-0.5 text-xs text-foreground">
            {getFormatBadge(format)}
          </li>
        ))}
      </ul>
      {ground && <p className="text-sm text-foreground">{ground}</p>}
      {amenities.length > 0 && <p className="text-sm text-muted-foreground">{amenities.join(", ")}</p>}
    </section>
  );
}
