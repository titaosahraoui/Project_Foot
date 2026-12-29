import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import type { DirectBookingClash } from "@footconnect/shared";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { customerLabel, newDirectBookingForm, type NewBookingStart } from "@/lib/directBookings";
import { formatAlgiersDateTime } from "@/lib/formatTime";
import { queryKeys } from "@/lib/queryKeys";
import { DirectBookingForm } from "./DirectBookingForm";
import { ClashSheet } from "./DirectBookingSheet";

/** Adds a customer who booked by phone or at the venue. */
export function NewBookingSheet({ start, onClose }: { start: NewBookingStart; onClose: () => void }) {
  const [clash, setClash] = useState<DirectBookingClash | null>(null);
  const { data: pitches, isError } = useQuery({ queryKey: queryKeys.myPitches(), queryFn: () => api.getMyPitches() });
  const pitchId = start.pitchId ?? pitches?.[0]?.id;

  return (
    // A click beside the panel keeps it: the customer is on the phone and what was typed would be lost.
    <Sheet open onOpenChange={(next) => !next && onClose()} disablePointerDismissal>
      <SheetContent
        side="right"
        className="w-full gap-0 p-0 data-[side=right]:sm:max-w-[440px]"
        // After a click on the board only the customer is missing.
        initialFocus={() => document.getElementById(start.startAt ? "booking-customer" : "booking-pitch")}
      >
        <SheetHeader className="border-b border-border p-6 pr-12">
          <SheetTitle className="font-sans text-lg font-semibold">New booking</SheetTitle>
          <SheetDescription>For a customer who booked by phone or at the venue.</SheetDescription>
        </SheetHeader>
        {pitches && pitchId ? (
          <DirectBookingForm
            pitches={pitches}
            initial={() => newDirectBookingForm({ ...start, pitchId }, new Date())}
            onSaved={(booking) => {
              toast.success(`${customerLabel(booking)} added, ${formatAlgiersDateTime(booking.startAt)}.`);
              onClose();
            }}
            onCancel={onClose}
            onLeave={onClose}
            onOpenClash={setClash}
          />
        ) : pitches || isError ? (
          <Alert variant="destructive" className="m-6 w-auto">
            <AlertDescription>{isError ? "Your Pitches could not be loaded. Close this and try again." : "Create a Pitch first."}</AlertDescription>
          </Alert>
        ) : (
          <Skeleton className="m-6 h-64 rounded-xl" />
        )}
        {clash && <ClashSheet clash={clash} onClose={() => setClash(null)} />}
      </SheetContent>
    </Sheet>
  );
}
