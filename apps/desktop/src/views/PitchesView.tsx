import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import type { Pitch } from "@footconnect/shared";
import { OwnerShell } from "@/components/layout/OwnerShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { PitchVisibilityBadge, PitchVisibilityExplanation } from "@/components/pitches/PitchVisibilityBadge";
import { Button, buttonVariants } from "@/components/ui/button";
import { api } from "@/lib/api";
import { fromPriceLabel, getFormatBadge, getSurfaceLabel } from "@/lib/formatPitch";
import { queryKeys } from "@/lib/queryKeys";
import { cn } from "@/lib/utils";

const PRIMARY_LINK_CLASS = cn(buttonVariants({ size: "lg" }), "min-h-11 font-heading text-xs font-bold tracking-wider uppercase");

/** Pitches: the owner's Pitches as cards, each with its visibility, Game Options from-price and a link to manage it. */
export function PitchesView() {
  const pitchesQuery = useQuery({
    queryKey: queryKeys.myPitches(),
    queryFn: () => api.getMyPitches(),
  });
  const pitches = pitchesQuery.data;

  return (
    <OwnerShell busy={pitchesQuery.isLoading}>
      <PageHeader title="Pitches" />
      <div className="mx-auto w-full max-w-7xl space-y-8 p-4 md:p-8">
        <div className="flex flex-col gap-4 border-b border-border pb-4 sm:flex-row sm:items-end sm:justify-between">
          <p className="text-sm text-muted-foreground">Manage your Pitches, Game Options, Operating Hours and Booking settings.</p>
          <Link to="/pitches/new" className={PRIMARY_LINK_CLASS}>
            <Plus aria-hidden />
            New Pitch
          </Link>
        </div>

        {pitchesQuery.isLoading ? (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3" aria-label="Loading pitches">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-64 animate-pulse rounded-2xl border border-border bg-muted/40" />
            ))}
          </div>
        ) : pitchesQuery.isError ? (
          <div role="alert" className="space-y-3 rounded-xl border border-destructive/20 bg-destructive/10 p-6 text-center text-destructive">
            <p className="text-sm font-semibold">Failed to load pitches. Please try again.</p>
            <Button type="button" variant="outline" size="lg" onClick={() => void pitchesQuery.refetch()}>
              Retry Request
            </Button>
          </div>
        ) : !pitches || pitches.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-border bg-card p-12 text-center">
            <span className="mb-3 text-4xl" aria-hidden="true">
              🏟️
            </span>
            <h2 className="font-heading text-lg font-bold tracking-wider text-foreground uppercase">No Pitches Registered Yet</h2>
            <p className="mt-1 mb-6 max-w-sm text-sm text-muted-foreground">Get started by adding your first Pitch to host Teams and matches.</p>
            <Link to="/pitches/new" className={PRIMARY_LINK_CLASS}>
              Create Your First Pitch
            </Link>
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {pitches.map((pitch) => (
              <PitchCard key={pitch.id} pitch={pitch} />
            ))}
          </ul>
        )}
      </div>
    </OwnerShell>
  );
}

function PitchCard({ pitch }: { pitch: Pitch }) {
  return (
    <li className="group flex flex-col justify-between rounded-xl border border-border bg-card p-6 shadow-sm transition-colors hover:border-primary/40">
      <div>
        <div className="mb-3 flex items-start justify-between gap-2">
          <h2 className="font-heading text-lg font-bold tracking-wider text-foreground uppercase transition-colors group-hover:text-primary">
            {pitch.name}
          </h2>
          <PitchVisibilityBadge pitch={pitch} />
        </div>
        <PitchVisibilityExplanation pitch={pitch} />

        <p className="my-4 flex items-center gap-1 text-xs text-muted-foreground">
          <span aria-hidden="true">📍</span> {pitch.address}, {pitch.city}
        </p>

        <div className="mb-4 flex flex-wrap gap-2">
          {pitch.supportedFormats.length > 0 ? (
            pitch.supportedFormats.map((format) => (
              <span key={format} className="rounded bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground">
                {getFormatBadge(format)}
              </span>
            ))
          ) : (
            <span className="rounded bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground">No Game Options</span>
          )}
          <span className="rounded bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground">{getSurfaceLabel(pitch.surface)}</span>
        </div>

        {pitch.description && <p className="mb-4 line-clamp-2 text-xs text-muted-foreground">{pitch.description}</p>}
      </div>

      <div className="flex items-center justify-between border-t border-border pt-4">
        <span className="font-mono text-base font-bold text-success">{fromPriceLabel(pitch.fromPrice)}</span>
        <Link
          to="/pitches/$id"
          params={{ id: pitch.id }}
          aria-label={`Manage ${pitch.name}`}
          className={cn(buttonVariants({ variant: "secondary", size: "lg" }), "min-h-11 font-heading text-xs font-bold tracking-wider uppercase")}
        >
          Manage Pitch →
        </Link>
      </div>
    </li>
  );
}
