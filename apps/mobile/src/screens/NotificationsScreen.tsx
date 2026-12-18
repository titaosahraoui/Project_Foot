import { LargeTitle, ScreenState } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Text } from "@/components/ui/text";
import type { NotificationDto, PaginatedNotifications } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { useNavigation } from "@react-navigation/native";
import { focusManager, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as React from "react";
import { AppState, type AppStateStatus, Platform, RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { NotificationRow } from "../components/notifications";
import { api } from "../lib/api";
import { groupByDay, resolveNotificationDeepLink } from "../lib/notification-center";
import { queryKeys } from "../lib/query-keys";
import { formatClock, formatWhen } from "../lib/time-words";

/** Checks that a notification's Challenge, match or Booking still exists before opening it. */
async function stillExists(notification: NotificationDto): Promise<boolean> {
  const { resourceType, resourceId } = notification;
  if (!resourceId) return true;
  if (resourceType === "challenge") return Boolean(await api.getChallenge(resourceId));
  if (resourceType === "match") return Boolean(await api.getMatch(resourceId));
  if (resourceType === "booking") return Boolean(await api.getBooking(resourceId));
  return true;
}

/** When it arrived: the clock in Today and Yesterday, with its day further back. */
function arrivedAt(iso: string, earlier: boolean, now: Date): string {
  return earlier ? formatWhen(iso, now) : formatClock(iso);
}

/** Notifications, grouped by Today, Yesterday and Earlier. One tap opens one and marks it read. */
export function NotificationsScreen() {
  const navigation = useNavigation<any>();
  const queryClient = useQueryClient();
  const [unavailable, setUnavailable] = React.useState<ReadonlySet<string>>(new Set());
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
    setOpeningId(notification.id);
    try {
      if (link.requiresPreflight && !(await stillExists(notification))) {
        setUnavailable((old) => new Set(old).add(notification.id));
        return;
      }
      navigation.navigate(link.tab, { screen: link.screen, params: link.params });
    } catch {
      setUnavailable((old) => new Set(old).add(notification.id));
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
    return groupByDay(list.data.items, now).map((group) => (
      <View key={group.title} className="gap-1">
        <Text accessibilityRole="header" className="font-sans-semibold text-muted-foreground text-sm">
          {group.title}
        </Text>
        {group.items.map((n, i) => (
          <View key={n.id}>
            {i > 0 ? <Separator /> : null}
            <NotificationRow
              notification={n}
              time={arrivedAt(new Date(n.createdAt).toISOString(), group.title === "Earlier", now)}
              unavailable={unavailable.has(n.id)}
              opening={openingId === n.id}
              onPress={(item) => void open(item)}
            />
          </View>
        ))}
      </View>
    ));
  })();

  return (
    // SafeAreaView ignores className on native, so it takes style; the ScrollView carries the theme.
    <SafeAreaView edges={["top"]} style={{ flex: 1 }}>
      <ScrollView
        className="bg-background flex-1"
        contentContainerClassName="gap-6 px-4 pb-10 pt-4"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.brand} colors={[colors.brand]} />
        }
      >
        <LargeTitle
          title="Notifications"
          actions={
            unreadCount > 0 ? (
              <Button
                variant="ghost"
                className="h-auto min-h-11"
                disabled={markAllRead.isPending}
                onPress={() => markAllRead.mutate()}
              >
                <Text>Mark all as read</Text>
              </Button>
            ) : null
          }
        />
        {body}
      </ScrollView>
    </SafeAreaView>
  );
}
