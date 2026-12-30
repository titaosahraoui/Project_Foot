import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { Plus } from "lucide-react";
import type { DirectBooking } from "@footconnect/shared";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth/AuthContext";
import type { NewBookingStart } from "@/lib/directBookings";
import { DirectBookingSheet } from "./DirectBookingSheet";
import { NewBookingSheet } from "./NewBookingSheet";

interface BookingPanels {
  /** Direct Bookings are for the Pitch's owner only: the API refuses an Admin (docs/design.md). */
  hasDirectBookings: boolean;
  /** Opens New booking. One already open stays as it is, with what was typed. */
  newBooking: (start?: NewBookingStart) => void;
  /** `onClosed` is for a list that may have lost the Booking while its panel was open. */
  openDirectBooking: (booking: DirectBooking, onClosed?: () => void) => void;
}

const BookingPanelsContext = createContext<BookingPanels | null>(null);

export function useBookingPanels(): BookingPanels {
  const context = useContext(BookingPanelsContext);
  if (!context) throw new Error("useBookingPanels must be used inside BookingPanelsProvider");
  return context;
}

/** Holds the New booking and Direct Booking panels, so every page and Ctrl+K open the same ones. */
export function BookingPanelsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const hasDirectBookings = user?.roles.includes("PITCH_OWNER") ?? false;
  const [start, setStart] = useState<NewBookingStart | null>(null);
  const [opened, setOpened] = useState<{ booking: DirectBooking; onClosed?: () => void } | null>(null);

  const value = useMemo(
    () => ({
      hasDirectBookings,
      newBooking: (next: NewBookingStart = {}) => {
        setOpened(null);
        setStart((current) => current ?? next);
      },
      openDirectBooking: (booking: DirectBooking, onClosed?: () => void) => setOpened({ booking, onClosed }),
    }),
    [hasDirectBookings],
  );

  return (
    <BookingPanelsContext.Provider value={value}>
      {children}
      {start && <NewBookingSheet start={start} onClose={() => setStart(null)} />}
      {opened && (
        <DirectBookingSheet
          key={opened.booking.id}
          id={opened.booking.id}
          initialBooking={opened.booking}
          onClose={() => {
            setOpened(null);
            opened.onClosed?.();
          }}
        />
      )}
    </BookingPanelsContext.Provider>
  );
}

/** The New booking button in a page's header. */
export function NewBookingButton({ start }: { start?: NewBookingStart }) {
  const { hasDirectBookings, newBooking } = useBookingPanels();
  if (!hasDirectBookings) return null;
  return (
    <Button type="button" className="h-9" onClick={() => newBooking(start)}>
      <Plus aria-hidden />
      New booking
    </Button>
  );
}
