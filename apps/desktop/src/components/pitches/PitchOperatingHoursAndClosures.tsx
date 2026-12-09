import type { PitchDetail } from "@footconnect/shared";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { OperatingHoursEditor } from "./OperatingHoursEditor";
import { PitchClosures } from "./PitchClosures";

/** The Operating Hours & Closures tab: two sub-tabs, the weekly hours and the one-off Closures. */
export function PitchOperatingHoursAndClosures({ pitch, canEditHours }: { pitch: PitchDetail; canEditHours: boolean }) {
  const closureCount = (pitch.blocks ?? []).filter((block) => !block.cancelledAt).length;

  return (
    <Tabs defaultValue="hours" className="gap-6">
      <TabsList variant="line" aria-label="Operating Hours and Closures" className="h-auto w-full justify-start border-b border-border">
        <TabsTrigger value="hours" className="min-h-11 flex-none px-4 font-heading text-xs font-bold tracking-wider uppercase">
          Operating Hours
        </TabsTrigger>
        <TabsTrigger value="closures" className="min-h-11 flex-none gap-2 px-4 font-heading text-xs font-bold tracking-wider uppercase">
          Closures &amp; Maintenance
          {closureCount > 0 && (
            <span className="rounded-full border border-warning/30 bg-warning/20 px-1.5 py-0.5 font-mono text-[10px] text-warning">{closureCount}</span>
          )}
        </TabsTrigger>
      </TabsList>
      <TabsContent value="hours">
        <OperatingHoursEditor pitchId={pitch.id} canEdit={canEditHours} />
      </TabsContent>
      <TabsContent value="closures">
        <PitchClosures pitch={pitch} />
      </TabsContent>
    </Tabs>
  );
}
