import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";
import type { NotificationDto } from "@footconnect/shared";
import type { LucideIcon } from "lucide-react-native";
import { Bell, Calendar, CalendarClock, ShieldCheck, Swords, TrendingUp, Users } from "lucide-react-native";
import { ActivityIndicator, Pressable, View } from "react-native";
import { colors } from "@footconnect/ui";
import { getNotificationMeta, type NotificationIconName } from "../../lib/notification-center";

const ICONS: Record<NotificationIconName, LucideIcon> = {
  swords: Swords,
  calendar: Calendar,
  "calendar-clock": CalendarClock,
  "shield-check": ShieldCheck,
  "trending-up": TrendingUp,
  users: Users,
  bell: Bell,
};

/**
 * One notification, and one tap target: tapping opens it and marks it read. An unread one has
 * a dot, a semibold title and "Unread" at the start of its accessible name.
 */
function NotificationRow({
  notification,
  time,
  unavailable,
  opening,
  onPress,
}: {
  notification: NotificationDto;
  /** When it arrived, in words: "19:05" in Today and Yesterday, "Tue 8 Dec, 19:05" earlier. */
  time: string;
  /** Its Challenge, match or Booking no longer exists. */
  unavailable?: boolean;
  opening?: boolean;
  onPress: (notification: NotificationDto) => void;
}) {
  const unread = notification.readAt === null;
  const icon = ICONS[getNotificationMeta(notification.type).icon];
  const label = [
    unread ? "Unread" : undefined,
    notification.title,
    notification.body,
    time,
    unavailable ? "No longer available" : undefined,
  ]
    .filter((part): part is string => Boolean(part))
    .join(", ");

  return (
    <Pressable
      onPress={() => onPress(notification)}
      disabled={opening}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: opening }}
      className="min-h-14 flex-row items-start gap-3 py-3 active:opacity-70"
    >
      <View className="bg-muted size-10 items-center justify-center rounded-full">
        <Icon as={icon} aria-hidden className="text-muted-foreground size-5" />
      </View>
      <View className="flex-1 gap-1">
        <Text
          numberOfLines={2}
          className={cn("text-foreground text-base", unread ? "font-sans-semibold" : "font-sans")}
        >
          {notification.title}
        </Text>
        <Text numberOfLines={3} className="text-muted-foreground text-sm">
          {notification.body}
        </Text>
        <Text className="text-muted-foreground text-sm tabular-nums">{time}</Text>
        {unavailable ? (
          <Text className="text-destructive text-sm">This is no longer available.</Text>
        ) : null}
      </View>
      <View className="h-10 w-4 items-center justify-center">
        {opening ? (
          <ActivityIndicator size="small" color={colors.brand} />
        ) : unread ? (
          <View aria-hidden className="bg-primary size-2.5 rounded-full" />
        ) : null}
      </View>
    </Pressable>
  );
}

export { NotificationRow };
