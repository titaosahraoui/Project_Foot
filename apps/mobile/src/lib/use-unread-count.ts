import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { queryKeys } from "./query-keys";

/** The Inbox's unread count, for the bell and the app's icon. */
export function useUnreadCount() {
  return useQuery({
    queryKey: queryKeys.notificationsBadge,
    queryFn: () => api.getNotifications({ page: 1, pageSize: 1, unread: true }),
    refetchInterval: 15000,
    select: (page) => page.unreadCount,
  });
}
