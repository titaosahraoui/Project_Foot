import { useEffect, useRef } from "react";
import type { ViewerActionQueueItem } from "@footconnect/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocation, useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { isWindowInFront } from "@/lib/appWindow";
import { useAuth } from "@/lib/auth/AuthContext";
import { cancellationWords, createOwnerAlerts, reminderWords } from "@/lib/ownerAlerts";
import { isRouteActive } from "@/lib/ownerNavigation";
import { queryKeys } from "@/lib/queryKeys";
import { showWindowsAlert } from "@/lib/windowsAlert";

const REMINDER_TOAST_ID = "booking-request-reminder";
const CANCELLED_TOAST_ID = "cancelled-bookings";

/**
 * Tells a Pitch Owner what happened while they use another app: a Windows alert when this window
 * isn't in front. `NewRequestAlert` refreshes the action queue and shows new requests inside the
 * dashboard; this shows the reminders and the cancellations there. It renders nothing itself.
 */
export function OwnerAlerts() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const router = useRouter();
  const { pathname } = useLocation();
  const onRequests = isRouteActive("/requests", pathname);
  // The API refuses everything else until a temporary password is changed.
  const enabled = !!user?.roles.includes("PITCH_OWNER") && !user.mustChangePassword;

  const { data: queue, dataUpdatedAt } = useQuery({
    queryKey: queryKeys.viewerActionQueue(),
    queryFn: () => api.getViewerActionQueue(),
    enabled,
  });

  const signedIn = useRef(false);
  /** What the reminder and the cancellation inside the dashboard are about, while they show. */
  const reminded = useRef<ViewerActionQueueItem[]>([]);
  const cancelled = useRef<string[]>([]);
  const alerts = useRef<ReturnType<typeof createOwnerAlerts> | null>(null);

  // `dataUpdatedAt` moves with every refresh, also when the queue is the same: that is when to look
  // for new notifications.
  useEffect(() => {
    if (!queue || !enabled) return;
    alerts.current ??= createOwnerAlerts({
      getNotifications: async () => {
        const page = await queryClient.fetchQuery({
          queryKey: queryKeys.ownerNotifications(),
          queryFn: () => api.getNotifications({ page: 1, pageSize: 50 }),
        });
        return page.items;
      },
      getBooking: (id) =>
        queryClient.fetchQuery({ queryKey: queryKeys.bookingDetail(id), queryFn: () => api.getBooking(id) }),
    });

    const showReminders = (reminders: ViewerActionQueueItem[]) => {
      reminded.current = reminders;
      if (reminders.length === 0) return void toast.dismiss(REMINDER_TOAST_ID);
      const { title, body } = reminderWords(reminders);
      toast.info(title, {
        id: REMINDER_TOAST_ID,
        description: body,
        duration: Infinity,
        closeButton: true,
        action: { label: "Open Requests", onClick: () => void router.navigate({ to: "/requests" }) },
        onDismiss: () => {
          reminded.current = [];
        },
      });
    };

    const waiting = queue.ownerConfirmationsPending ?? [];
    const stillWaiting = reminded.current.filter(({ id }) => waiting.some((item) => item.id === id));
    if (stillWaiting.length < reminded.current.length) showReminders(stillWaiting);

    void alerts.current.read(waiting).then(async ({ alert, reminders, cancellations }) => {
      if (!alert) return;
      const inFront = await isWindowInFront().catch(() => false);
      if (!signedIn.current) return;
      // An owner looking at Requests already sees each deadline.
      const seesRequests = inFront && isRouteActive("/requests", router.state.location.pathname);
      if (reminders.length > 0 && !seesRequests) {
        showReminders([...reminded.current, ...reminders]);
      }
      if (cancellations.length > 0) {
        cancelled.current = [...cancelled.current, ...cancellations];
        const { title, body } = cancellationWords(cancelled.current);
        toast.info(title, {
          id: CANCELLED_TOAST_ID,
          description: <span className="whitespace-pre-line">{body}</span>,
          duration: Infinity,
          closeButton: true,
          onDismiss: () => {
            cancelled.current = [];
          },
        });
      }
      if (!inFront) showWindowsAlert(alert);
    });
  }, [queue, dataUpdatedAt, enabled, queryClient, router]);

  useEffect(() => {
    if (!onRequests) return;
    reminded.current = [];
    toast.dismiss(REMINDER_TOAST_ID);
  }, [onRequests]);

  // Signing out leaves these pages: the next account must not see this one's alerts.
  useEffect(() => {
    signedIn.current = true;
    return () => {
      signedIn.current = false;
      toast.dismiss(REMINDER_TOAST_ID);
      toast.dismiss(CANCELLED_TOAST_ID);
    };
  }, []);

  return null;
}
