import { useQuery } from "@tanstack/react-query";
import type { DirectBookingClash, PitchDetail } from "@footconnect/shared";
import { api } from "@/lib/api";
import { clashCopy, type ClashDetail } from "@/lib/directBookings";
import { queryKeys } from "@/lib/queryKeys";

/** What has a time and how to get past it, with the Booking or Direct Booking loaded to name it. */
export function useClashCopy(clash: DirectBookingClash, pitch: PitchDetail | undefined) {
  const booking = useQuery({
    queryKey: queryKeys.bookingDetail(clash.id),
    queryFn: () => api.getBooking(clash.id),
    enabled: clash.kind === "BOOKING",
  });
  const directBooking = useQuery({
    queryKey: queryKeys.directBooking(clash.id),
    queryFn: () => api.getDirectBooking(clash.id),
    enabled: clash.kind === "DIRECT_BOOKING",
  });
  const details: Record<DirectBookingClash["kind"], ClashDetail | undefined> = {
    BOOKING: booking.data,
    DIRECT_BOOKING: directBooking.data,
    CLOSURE: pitch?.blocks?.find((block) => block.id === clash.id),
    TOURNAMENT_MATCH: undefined,
  };
  return clashCopy(clash, details[clash.kind]);
}
