import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  AppState,
  type AppStateStatus,
  FlatList,
  Platform,
  RefreshControl,
  StyleSheet,
  TouchableOpacity,
  View,
} from "react-native";
import { useNavigation } from "@react-navigation/native";
import { focusManager, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { NotificationDto, PaginatedNotifications } from "@footconnect/shared";
import { colors, radii, spacing } from "@footconnect/ui";
import { Icon, Text } from "../components/legacy";
import { NotificationRow } from "../components/notifications/NotificationRow";
import { fontFamily } from "../theme/fonts";
import { api } from "../lib/api";
import { resolveNotificationDeepLink } from "../lib/notification-center";

type FilterTab = "ALL" | "UNREAD";

export function NotificationsScreen() {
  const navigation = useNavigation<any>();
  const queryClient = useQueryClient();

  const [filter, setFilter] = useState<FilterTab>("ALL");
  const [expiredIds, setExpiredIds] = useState<Set<string>>(new Set());
  const [navigatingId, setNavigatingId] = useState<string | null>(null);

  // Setup AppState listener to automatically pause/resume polling when backgrounded/foregrounded
  useEffect(() => {
    if (Platform.OS !== "web") {
      const sub = AppState.addEventListener("change", (status: AppStateStatus) => {
        focusManager.setFocused(status === "active");
      });
      return () => sub.remove();
    }
  }, []);

  // 1. Fetch Notifications with 15s foreground polling
  const {
    data: notificationsData,
    isLoading,
    isError,
    refetch,
    isRefetching,
  } = useQuery<PaginatedNotifications>({
    queryKey: ["notifications", "list"],
    queryFn: () => api.getNotifications({ page: 1, pageSize: 50 }),
    refetchInterval: 15000,
  });

  const unreadCount = notificationsData?.unreadCount ?? 0;
  const allItems = notificationsData?.items ?? [];

  // Filter items based on active tab
  const displayedItems =
    filter === "UNREAD" ? allItems.filter((n) => n.readAt === null) : allItems;

  // 2. Mark single notification as read mutation
  const markReadMutation = useMutation({
    mutationFn: (id: string) => api.markNotificationRead(id),
    onSuccess: (updated) => {
      queryClient.setQueryData<PaginatedNotifications>(
        ["notifications", "list"],
        (old) => {
          if (!old) return old;
          return {
            ...old,
            unreadCount: Math.max(0, old.unreadCount - 1),
            items: old.items.map((item) =>
              item.id === updated.id ? { ...item, readAt: updated.readAt } : item,
            ),
          };
        },
      );
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  // 3. Mark all notifications read mutation
  const markAllReadMutation = useMutation({
    mutationFn: () => api.markAllNotificationsRead(),
    onSuccess: () => {
      queryClient.setQueryData<PaginatedNotifications>(
        ["notifications", "list"],
        (old) => {
          if (!old) return old;
          const nowIso = new Date().toISOString();
          return {
            ...old,
            unreadCount: 0,
            items: old.items.map((item) => ({
              ...item,
              readAt: item.readAt ?? nowIso,
            })),
          };
        },
      );
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  // 4. Destination Navigation Handler
  // Rule: Mark read ONLY after the destination navigation succeeds.
  // Unknown or deleted resources show a safe expired state.
  const handlePressNotification = useCallback(
    async (notification: NotificationDto) => {
      const deepLink = resolveNotificationDeepLink(notification);

      if (!deepLink) {
        setExpiredIds((prev) => new Set(prev).add(notification.id));
        Alert.alert(
          "Resource Unavailable",
          "This notification reference is no longer available.",
          [
            { text: "Dismiss", style: "cancel" },
            {
              text: "Mark as read",
              onPress: () => {
                if (!notification.readAt) markReadMutation.mutate(notification.id);
              },
            },
          ],
        );
        return;
      }

      setNavigatingId(notification.id);

      try {
        // Pre-flight check & deep link routing
        if (notification.resourceType === "challenge" && notification.resourceId) {
          const challenge = await api.getChallenge(notification.resourceId);
          if (!challenge) {
            throw new Error("Challenge no longer exists");
          }
        } else if (notification.resourceType === "match" && notification.resourceId) {
          const match = await api.getMatch(notification.resourceId);
          if (!match) {
            throw new Error("Match fixture no longer exists");
          }
        } else if (notification.resourceType === "booking" && notification.resourceId) {
          const booking = await api.getBooking(notification.resourceId);
          if (!booking) {
            throw new Error("Booking no longer exists");
          }
        }

        navigation.navigate(deepLink.tab, {
          screen: deepLink.screen,
          params: deepLink.params,
        });

        // Navigation succeeded! Now mark as read.
        if (!notification.readAt) {
          await markReadMutation.mutateAsync(notification.id);
        }
      } catch (err: unknown) {
        // Safe expired state on unknown/deleted resources
        setExpiredIds((prev) => new Set(prev).add(notification.id));
        Alert.alert(
          "Resource Unavailable",
          "This match, challenge, or booking has expired or was deleted.",
          [
            { text: "Dismiss", style: "cancel" },
            {
              text: "Mark as read",
              onPress: () => {
                if (!notification.readAt) markReadMutation.mutate(notification.id);
              },
            },
          ],
        );
      } finally {
        setNavigatingId(null);
      }
    },
    [navigation, markReadMutation],
  );

  const handleMarkSingleRead = useCallback(
    (notification: NotificationDto) => {
      markReadMutation.mutate(notification.id);
    },
    [markReadMutation],
  );

  return (
    <View style={styles.container}>
      {/* Screen Header */}
      <View style={styles.header}>
        <View style={styles.headerTitleRow}>
          <View>
            <Text style={styles.headerTitle}>ACTION CENTER</Text>
            <Text style={styles.headerSubtitle}>
              {unreadCount > 0
                ? `${unreadCount} unread action${unreadCount > 1 ? "s" : ""}`
                : "All actions caught up"}
            </Text>
          </View>

          {unreadCount > 0 && (
            <TouchableOpacity
              style={styles.markAllBtn}
              activeOpacity={0.7}
              onPress={() => markAllReadMutation.mutate()}
              disabled={markAllReadMutation.isPending}
              accessibilityRole="button"
              accessibilityLabel="Mark all notifications as read"
            >
              {markAllReadMutation.isPending ? (
                <ActivityIndicator size="small" color={colors.primaryContainer} />
              ) : (
                <>
                  <Icon name="check" size={14} color={colors.primaryContainer} />
                  <Text style={styles.markAllBtnText}>MARK ALL READ</Text>
                </>
              )}
            </TouchableOpacity>
          )}
        </View>

        {/* Filter Tabs */}
        <View style={styles.filterRow}>
          <TouchableOpacity
            style={[styles.filterTab, filter === "ALL" && styles.filterTabActive]}
            onPress={() => setFilter("ALL")}
            accessibilityRole="tab"
            accessibilityState={{ selected: filter === "ALL" }}
          >
            <Text
              style={[
                styles.filterTabText,
                filter === "ALL" && styles.filterTabTextActive,
              ]}
            >
              ALL ({allItems.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.filterTab, filter === "UNREAD" && styles.filterTabActive]}
            onPress={() => setFilter("UNREAD")}
            accessibilityRole="tab"
            accessibilityState={{ selected: filter === "UNREAD" }}
          >
            <Text
              style={[
                styles.filterTabText,
                filter === "UNREAD" && styles.filterTabTextActive,
              ]}
            >
              UNREAD ({unreadCount})
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Offline / Error Banner */}
      {isError && (
        <View style={styles.errorBanner}>
          <Icon name="alert-triangle" size={16} color={colors.loss} />
          <Text style={styles.errorText}>
            Unable to update notifications. Check connection and pull to refresh.
          </Text>
          <TouchableOpacity onPress={() => refetch()} style={styles.retryBtn}>
            <Text style={styles.retryBtnText}>RETRY</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Notifications List */}
      {isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primaryContainer} />
          <Text style={styles.loadingText}>Loading notifications...</Text>
        </View>
      ) : (
        <FlatList
          data={displayedItems}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <NotificationRow
              notification={item}
              onPress={handlePressNotification}
              onMarkRead={handleMarkSingleRead}
              isExpired={expiredIds.has(item.id)}
              isNavigating={navigatingId === item.id}
            />
          )}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={() => void refetch()}
              tintColor={colors.primaryContainer}
              colors={[colors.primaryContainer]}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIconCircle}>
                <Icon
                  name={filter === "UNREAD" ? "check" : "bell"}
                  size={32}
                  color={colors.primaryContainer}
                />
              </View>
              <Text style={styles.emptyTitle}>
                {filter === "UNREAD" ? "All Caught Up" : "No Notifications"}
              </Text>
              <Text style={styles.emptySubtitle}>
                {filter === "UNREAD"
                  ? "You have zero pending unread notifications."
                  : "You'll receive match challenges, booking updates, score submissions, and rating results here."}
              </Text>
              {filter === "UNREAD" && allItems.length > 0 && (
                <TouchableOpacity
                  style={styles.viewAllBtn}
                  onPress={() => setFilter("ALL")}
                >
                  <Text style={styles.viewAllBtnText}>VIEW ALL NOTIFICATIONS</Text>
                </TouchableOpacity>
              )}
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bgBase,
  },
  header: {
    backgroundColor: colors.surfaceContainerLowest,
    paddingTop: 16,
    paddingBottom: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  headerTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  headerTitle: {
    fontSize: 20,
    fontFamily: fontFamily.display,
    color: colors.textPrimary,
    letterSpacing: 0.5,
  },
  headerSubtitle: {
    fontSize: 12,
    fontFamily: fontFamily.body,
    color: colors.textSecondary,
    marginTop: 2,
  },
  markAllBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(195, 244, 0, 0.12)",
    borderWidth: 1,
    borderColor: "rgba(195, 244, 0, 0.35)",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.sm ?? 6,
    gap: 6,
  },
  markAllBtnText: {
    fontSize: 11,
    fontFamily: fontFamily.headline,
    color: colors.primaryContainer,
    letterSpacing: 0.5,
  },
  filterRow: {
    flexDirection: "row",
    gap: 10,
  },
  filterTab: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: colors.surfaceContainerLow,
  },
  filterTabActive: {
    backgroundColor: colors.primaryContainer,
  },
  filterTabText: {
    fontSize: 11,
    fontFamily: fontFamily.headline,
    color: colors.onSurfaceVariant,
    letterSpacing: 0.5,
  },
  filterTabTextActive: {
    color: colors.onPrimary,
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.lossBg,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255, 59, 59, 0.2)",
    gap: 8,
  },
  errorText: {
    flex: 1,
    fontSize: 12,
    color: colors.loss,
    fontFamily: fontFamily.body,
  },
  retryBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    backgroundColor: "rgba(255, 59, 59, 0.2)",
    borderRadius: 4,
  },
  retryBtnText: {
    fontSize: 10,
    fontFamily: fontFamily.headline,
    color: colors.loss,
  },
  listContent: {
    padding: 16,
    flexGrow: 1,
  },
  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  loadingText: {
    fontSize: 14,
    fontFamily: fontFamily.body,
    color: colors.textSecondary,
  },
  emptyContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 60,
    paddingHorizontal: 24,
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "rgba(195, 244, 0, 0.12)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 18,
    fontFamily: fontFamily.headline,
    color: colors.textPrimary,
    marginBottom: 8,
    textAlign: "center",
  },
  emptySubtitle: {
    fontSize: 13,
    fontFamily: fontFamily.body,
    color: colors.onSurfaceVariant,
    textAlign: "center",
    lineHeight: 18,
    marginBottom: 20,
  },
  viewAllBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: colors.surfaceContainerHigh,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  viewAllBtnText: {
    fontSize: 11,
    fontFamily: fontFamily.headline,
    color: colors.primaryContainer,
    letterSpacing: 0.5,
  },
});
