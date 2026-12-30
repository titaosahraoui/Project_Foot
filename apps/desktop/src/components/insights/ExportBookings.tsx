import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { toast } from "sonner";
import type { InsightsBooking, InsightsQuery } from "@footconnect/shared";
import { Button } from "@/components/ui/button";
import { getAllInsightsBookings } from "@/lib/bookingQueries";
import { insightsCsv } from "@/lib/insightsExport";
import { queryKeys } from "@/lib/queryKeys";
import { saveFile } from "@/lib/saveFile";

/** Saves the Bookings behind the numbers as a file for Excel, where the owner chooses. */
export function ExportBookings({ query, disabled }: { query: InsightsQuery; disabled: boolean }) {
  const queryClient = useQueryClient();
  const [isExporting, setIsExporting] = useState(false);

  async function exportBookings() {
    setIsExporting(true);
    try {
      const path = await saveFile.choosePlace(`FootConnect ${query.startDay} to ${query.endDay}.csv`, { name: "CSV", extensions: ["csv"] });
      if (!path) return;
      let bookings: InsightsBooking[];
      try {
        bookings = await getAllInsightsBookings(query);
      } catch {
        toast.error("The Bookings could not be loaded, so nothing was saved. Try again.");
        return;
      }
      // The page can be a minute old. Its numbers and the file's should be of the same moment.
      void queryClient.invalidateQueries({ queryKey: queryKeys.insightsAll() });
      await saveFile.write(path, insightsCsv(bookings));
      toast.success(`Exported ${bookings.length} ${bookings.length === 1 ? "Booking" : "Bookings"}.`);
    } catch {
      toast.error("The file could not be saved. If it's open in Excel, close it and try again.");
    } finally {
      setIsExporting(false);
    }
  }

  return (
    <Button type="button" variant="outline" className="h-9 aria-disabled:pointer-events-none aria-disabled:opacity-50" disabled={disabled || isExporting} focusableWhenDisabled onClick={() => void exportBookings()}>
      <Download aria-hidden />
      {isExporting ? "Exporting…" : "Export"}
    </Button>
  );
}
