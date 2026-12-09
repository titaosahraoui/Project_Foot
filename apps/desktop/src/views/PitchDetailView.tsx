import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useParams, useSearch } from "@tanstack/react-router";
import type { PitchDetail } from "@footconnect/shared";
import { OwnerShell } from "@/components/layout/OwnerShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { PitchBookingSettingsEditor } from "@/components/pitches/PitchBookingSettingsEditor";
import { PitchGameOptionsEditor } from "@/components/pitches/PitchGameOptionsEditor";
import { PitchOperatingHoursAndClosures } from "@/components/pitches/PitchOperatingHoursAndClosures";
import { PitchBreadcrumb } from "@/components/pitches/PitchBreadcrumb";
import { PitchDetailsEditor } from "@/components/pitches/PitchDetailsEditor";
import { PitchVisibilityBadge } from "@/components/pitches/PitchVisibilityBadge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthContext";
import { fromPriceLabel, getFormatBadge, getSurfaceLabel } from "@/lib/formatPitch";
import { PITCH_TABS, type PitchTab } from "@/lib/pitchSearch";
import { queryKeys } from "@/lib/queryKeys";
import { cn } from "@/lib/utils";

const TAB_LABELS: Record<PitchTab, { label: string; icon: string }> = {
  details: { label: "Details", icon: "📋" },
  "game-options": { label: "Game Options", icon: "⚽" },
  "operating-hours-closures": { label: "Operating Hours & Closures", icon: "⏱️" },
  "booking-settings": { label: "Booking Settings", icon: "⚙️" },
};

/**
 * One Pitch, in four tabs. The open tab lives in the URL (`?tab=`) and switching writes it back with
 * `replace`, so a reload keeps the tab and Back leaves the Pitch (the web page kept it in local state).
 */
export function PitchDetailView() {
  const { id } = useParams({ from: "/_authenticated/pitches/$id/" });
  const { tab = "details" } = useSearch({ from: "/_authenticated/pitches/$id/" });
  const navigate = useNavigate({ from: "/pitches/$id/" });
  const { user } = useAuth();

  const pitchQuery = useQuery({
    queryKey: queryKeys.pitch(id),
    queryFn: () => api.getPitch(id),
  });
  const pitch = pitchQuery.data;

  function selectTab(next: PitchTab) {
    void navigate({ search: (prev) => ({ ...prev, tab: next }), replace: true });
  }

  if (pitchQuery.isLoading) {
    return (
      <OwnerShell busy mainClassName="flex flex-col">
        <PageHeader title="Pitch" />
        <div className="flex flex-1 items-center justify-center p-12 text-sm text-muted-foreground">Loading pitch details...</div>
      </OwnerShell>
    );
  }

  if (pitchQuery.isError || !pitch) {
    return (
      <OwnerShell mainClassName="flex flex-col">
        <PageHeader title="Pitch" />
        <div role="alert" className="flex flex-1 flex-col items-center justify-center space-y-4 p-12 text-center">
          <h2 className="font-heading text-xl font-bold tracking-wider text-destructive uppercase">Pitch not found</h2>
          <p className="max-w-md text-xs text-muted-foreground">
            {pitchQuery.error instanceof Error ? pitchQuery.error.message : "Unable to retrieve pitch information."}
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <Button type="button" variant="outline" size="lg" className="min-h-11" onClick={() => void pitchQuery.refetch()}>
              Retry
            </Button>
            <Link to="/pitches" className={cn(buttonVariants({ size: "lg" }), "min-h-11")}>
              Back to Pitches
            </Link>
          </div>
        </div>
      </OwnerShell>
    );
  }

  return (
    <OwnerShell>
      <PageHeader title={pitch.name} />
      <div className="mx-auto w-full max-w-6xl space-y-6 p-4 md:p-8">
        <PitchBreadcrumb
          current={pitch.name}
          aside={
            <Link to="/pitches" className="font-heading font-semibold tracking-wider uppercase transition-colors hover:text-foreground">
              ← Back to List
            </Link>
          }
        />

        <Tabs value={tab} onValueChange={(value) => selectTab(value as PitchTab)} className="gap-6">
          <div className="space-y-4 rounded-xl border border-border bg-card p-6">
            <PitchSummary pitch={pitch} />
            <TabsList variant="line" aria-label="Pitch management tabs" className="h-auto w-full justify-start overflow-x-auto border-b border-border">
              {PITCH_TABS.map((value) => (
                <TabsTrigger key={value} value={value} className="min-h-11 flex-none px-4 font-heading text-xs font-bold tracking-wider uppercase">
                  <span aria-hidden="true">{TAB_LABELS[value].icon}</span>
                  {TAB_LABELS[value].label}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>

          <TabsContent value="details">
            <PitchDetailsEditor key={pitch.id} pitch={pitch} />
          </TabsContent>
          <TabsContent value="game-options">
            <PitchGameOptionsEditor key={pitch.id} pitch={pitch} />
          </TabsContent>
          <TabsContent value="operating-hours-closures">
            <PitchOperatingHoursAndClosures
              key={pitch.id}
              pitch={pitch}
              canEditHours={user !== null && (user.id === pitch.ownerId || user.roles.includes("ADMIN"))}
            />
          </TabsContent>
          <TabsContent value="booking-settings">
            <PitchBookingSettingsEditor key={pitch.id} pitch={pitch} />
          </TabsContent>
        </Tabs>
      </div>
    </OwnerShell>
  );
}

function PitchSummary({ pitch }: { pitch: PitchDetail }) {
  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="font-heading text-2xl font-bold tracking-wider text-foreground uppercase">{pitch.name}</h2>
        <PitchVisibilityBadge pitch={pitch} />
      </div>
      <p className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span>
          <span aria-hidden="true">📍</span> {pitch.address}, {pitch.city}
        </span>
        <span aria-hidden="true">·</span>
        <span className="font-mono text-success">{fromPriceLabel(pitch.fromPrice)}</span>
        <span aria-hidden="true">·</span>
        <span>Supported: {pitch.supportedFormats.length > 0 ? pitch.supportedFormats.map(getFormatBadge).join(", ") : "None"}</span>
        <span aria-hidden="true">·</span>
        <span>{getSurfaceLabel(pitch.surface)}</span>
      </p>
    </div>
  );
}
