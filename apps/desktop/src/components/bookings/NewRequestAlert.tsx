import { useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthContext";
import { invalidateOwnerBookingQueries } from "@/lib/bookingQueries";
import { LIVE_REFRESH_MS } from "@/lib/liveRefresh";
import { newRequestsMessage, trackRequests, type RequestTracker } from "@/lib/newRequests";
import { isRouteActive } from "@/lib/ownerNavigation";
import { queryKeys } from "@/lib/queryKeys";

const TOAST_ID = "new-booking-requests";

/**
 * Keeps the action queue current while the owner is signed in, on every page and with the window in
 * the background, and alerts them when a Booking request arrives. It shows nothing itself.
 */
export function NewRequestAlert() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const onRequests = isRouteActive("/requests", pathname);
  const tracker = useRef<RequestTracker | null>(null);

  const { data: queue } = useQuery({
    queryKey: queryKeys.viewerActionQueue(),
    queryFn: () => api.getViewerActionQueue(),
    // The API refuses everything else until a temporary password is changed.
    enabled: !!user && !user.mustChangePassword,
    refetchInterval: LIVE_REFRESH_MS,
    refetchIntervalInBackground: true,
  });

  useEffect(() => {
    if (!queue) return;
    const last = tracker.current;
    const next = trackRequests(last, queue.ownerConfirmationsPending ?? []);
    // On Requests the owner is looking at the list, so nothing there stays unseen.
    tracker.current = { waiting: next.waiting, unseen: onRequests ? [] : next.unseen };

    if (next.changed) void invalidateOwnerBookingQueries(queryClient);

    if (onRequests) {
      if (next.arrived) {
        toast.info(newRequestsMessage(next.unseen).title, { duration: 8_000 });
      } else if (last?.unseen.length) {
        toast.dismiss(TOAST_ID);
      }
    } else if (next.unseen.length === 0) {
      if (last?.unseen.length) toast.dismiss(TOAST_ID);
    } else if (next.changed) {
      const { title, description } = newRequestsMessage(next.unseen);
      toast.info(title, {
        id: TOAST_ID,
        description,
        duration: Infinity,
        closeButton: true,
        action: { label: "Open Requests", onClick: () => void navigate({ to: "/requests" }) },
        onDismiss: () => {
          if (tracker.current) tracker.current = { ...tracker.current, unseen: [] };
        },
      });
    }
  }, [queue, onRequests, queryClient, navigate]);

  // Signing out leaves these pages: the next account must not see this one's alert.
  useEffect(() => () => void toast.dismiss(TOAST_ID), []);

  return null;
}
