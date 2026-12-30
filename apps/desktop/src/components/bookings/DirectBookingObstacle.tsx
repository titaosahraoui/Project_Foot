import type { Ref } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { TriangleAlert } from "lucide-react";
import type { DirectBookingClash, PitchDetail } from "@footconnect/shared";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { api } from "@/lib/api";
import { clashCopy, warningCopy, type ClashDetail, type Obstacle } from "@/lib/directBookings";
import { queryKeys } from "@/lib/queryKeys";

interface DirectBookingObstacleProps {
  obstacle: Obstacle;
  pitch: PitchDetail | undefined;
  /** The submit button's words once the owner may go ahead: "Add anyway". */
  anyway: string;
  onOpenClash: (clash: DirectBookingClash) => void;
  /** The owner goes to the Pitch's Closures. */
  onLeave: () => void;
  ref?: Ref<HTMLDivElement>;
}

/** Why a time was refused: what is there with a way to it, or a warning the owner can go past. */
export function DirectBookingObstacle({ obstacle, pitch, anyway, onOpenClash, onLeave, ref }: DirectBookingObstacleProps) {
  return (
    <Alert ref={ref} tabIndex={-1} className="border-warning/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
      <TriangleAlert aria-hidden className="text-warning!" />
      {obstacle.kind === "clash" ? (
        <Clash clash={obstacle.clash} pitch={pitch} onOpen={() => onOpenClash(obstacle.clash)} onLeave={onLeave} />
      ) : (
        <>
          <AlertTitle>{warningCopy(obstacle.warnings, pitch?.bufferMinutes ?? 0)}</AlertTitle>
          <AlertDescription>Choose {anyway} to go ahead, or change the time.</AlertDescription>
        </>
      )}
    </Alert>
  );
}

function Clash({ clash, pitch, onOpen, onLeave }: { clash: DirectBookingClash; pitch: PitchDetail | undefined; onOpen: () => void; onLeave: () => void }) {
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
  const { what, wayOut, action } = clashCopy(clash, details[clash.kind]);

  return (
    <>
      <AlertTitle>{what}</AlertTitle>
      <AlertDescription>
        <p className="mb-2!">{wayOut}</p>
        {!action ? null : clash.kind === "CLOSURE" ? (
          pitch && (
            <Link
              to="/pitches/$id"
              params={{ id: pitch.id }}
              search={{ tab: "operating-hours-closures" }}
              onClick={onLeave}
              className={buttonVariants({ variant: "outline", size: "sm", className: "text-foreground no-underline!" })}
            >
              {action}
            </Link>
          )
        ) : (
          <Button type="button" variant="outline" size="sm" className="text-foreground" onClick={onOpen}>
            {action}
          </Button>
        )}
      </AlertDescription>
    </>
  );
}
