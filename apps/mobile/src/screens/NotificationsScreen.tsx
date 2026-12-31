import { ScreenState } from "@/components/screen";
import { Entrance, Eyebrow } from "@/components/stadium";
import type { NotificationDto, PaginatedNotifications } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { useNavigation } from "@react-navigation/native";
import { focusManager, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as React from "react";
import { AppState, type AppStateStatus, Platform, RefreshControl, ScrollView, View } from "react-native";
import { InboxScore, NotificationCard, type OpenProblem } from "../components/notifications";
import { api } from "../lib/api";
import { groupByDay, isGone, resolveNotificationDeepLink } from "../lib/notification-center";
import { queryKeys } from "../lib/query-keys";
import { formatClock, formatWhen } from "../lib/time-words";

/** Checks that a notification's Challenge, match, Booking or tournament still exists before opening it. */
async function stillExists(notification: NotificationDto): Promise<boolean> {
  const { resourceType, resourceId } = notification;
  if (!resourceId) return true;
  if (resourceType === "challenge") return Boolean(await api.getChallenge(resourceId));
  if (resourceType === "match") return Boolean(await api.getMatch(resourceId));
  if (resourceType === "booking") return Boolean(await api.getBooking(resourceId));
  if (resourceType === "tournament") return Boolean(await api.getPlayerTournament(resourceId));
  if (resourceType === "tournament_proposal") return Boolean(await api.getTournamentProposal(resourceId));
  return true;
}

/** When it arrived: the clock in Today and Yesterday, with its day further back. */
function arrivedAt(iso: string, earlier: boolean, now: Date): string {
  return earlier ? formatWhen(iso, now) : formatClock(iso);
}

/**
 * Notifications, the Inbox: the unread count as a scoreboard, then cards by Today, Yesterday and
 * Earlier. One tap opens a card's page in the stack you're in and marks it read. No lime button.
 */
export function NotificationsScreen() {
  const navigation = useNavigation<any>();
  const queryClient = useQueryClient();
  const [problems, setProblems] = React.useState<ReadonlyMap<string, OpenProblem>>(new Map());
  const [openingId, setOpeningId] = React.useState<string | null>(null);
  const [refreshing, setRefreshing] = React.useState(false);

  // Polling pauses while the app is in the background.
  React.useEffect(() => {
    if (Platform.OS === "web") return;
    const sub = AppState.addEventListener("change", (status: AppStateStatus) => {
      focusManager.setFocused(status === "active");
    });
    return () => sub.remove();
  }, []);

  const list = useQuery<PaginatedNotifications>({
    queryKey: queryKeys.notificationsList,
    queryFn: () => api.getNotifications({ page: 1, pageSize: 50 }),
    refetchInterval: 15000,
  });

  const markRead = useMutation({
    mutationFn: (id: string) => api.markNotificationRead(id),
    onSuccess: (updated) => {
      queryClient.setQueryData<PaginatedNotifications>(queryKeys.notificationsList, (old) =>
        old
          ? {
              ...old,
              unreadCount: Math.max(0, old.unreadCount - 1),
              items: old.items.map((item) => (item.id === updated.id ? { ...item, readAt: updated.readAt } : item)),
            }
          : old,
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.notifications });
    },
  });

  const markAllRead = useMutation({
    mutationFn: () => api.markAllNotificationsRead(),
    onSuccess: () => {
      const nowIso = new Date().toISOString();
      queryClient.setQueryData<PaginatedNotifications>(queryKeys.notificationsList, (old) =>
        old ? { ...old, unreadCount: 0, items: old.items.map((item) => ({ ...item, readAt: item.readAt ?? nowIso })) } : old,
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.notifications });
    },
  });

  const open = async (notification: NotificationDto) => {
    if (notification.readAt === null) markRead.mutate(notification.id);
    const link = resolveNotificationDeepLink(notification);
    if (!link) return;
    const note = (problem: OpenProblem | null) =>
      setProblems((old) => {
        const next = new Map(old);
        if (problem) next.set(notification.id, problem);
        else next.delete(notification.id);
        return next;
      });
    setOpeningId(notification.id);
    try {
      if (link.requiresPreflight && !(await stillExists(notification))) {
        note("gone");
        return;
      }
      note(null);
      // The page opens in the stack of the tab you are in; every tab holds these screens.
      navigation.navigate(link.screen, link.params);
    } catch (error) {
      // A 404 means its challenge, match or Booking is gone; anything else may work on a retry.
      note(isGone(error) ? "gone" : "failed");
    } finally {
      setOpeningId(null);
    }
  };

  const refresh = async () => {
    setRefreshing(true);
    try {
      await list.refetch();
    } finally {
      setRefreshing(false);
    }
  };

  const unreadCount = list.data?.unreadCount ?? 0;
  const now = new Date();

  const body = (() => {
    if (list.isPending) return <ScreenState state="loading" />;
    if (list.isError) return <ScreenState state="error" onRetry={() => void list.refetch()} />;
    if (list.data.items.length === 0) {
      return (
        <ScreenState
          state="empty"
          title="No notifications yet"
          message="Challenges, Bookings, scores and Elo changes show up here."
        />
      );
    }
    return groupByDay(list.data.items, now).map((group, g) => (
      <View key={group.title} style={{ gap: 10 }}>
        <View accessibilityRole="header">
          <Eyebrow>{group.title}</Eyebrow>
        </View>
        {group.items.map((n, i) => (
          <Entrance key={n.id} index={g * 3 + i}>
            <NotificationCard
              notification={n}
              time={arrivedAt(new Date(n.createdAt).toISOString(), group.title === "Earlier", now)}
              problem={problems.get(n.id)}
              opening={openingId === n.id}
              onPress={(item) => void open(item)}
            />
          </Entrance>
        ))}
      </View>
    ));
  })();

  return (
    // The glass top bar carries the title and handles the top inset.
    <View style={{ flex: 1 }}>
      <ScrollView
        className="flex-1"
        contentContainerClassName="gap-6 px-4 pb-10 pt-4"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.brand} colors={[colors.brand]} />
        }
      >
        {list.data && list.data.items.length > 0 ? (
          <InboxScore
            unread={unreadCount}
            total={list.data.total}
            marking={markAllRead.isPending}
            onMarkAll={() => markAllRead.mutate()}
          />
        ) : null}
        {body}
      </ScrollView>
    </View>
  );
}
