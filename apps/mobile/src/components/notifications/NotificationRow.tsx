import React from "react";
import {
  ActivityIndicator,
  StyleSheet,
  TouchableOpacity,
  View,
} from "react-native";
import type { NotificationDto } from "@footconnect/shared";
import { colors, radii, spacing } from "@footconnect/ui";
import { Icon, Text } from "../legacy";
import { fontFamily } from "../../theme/fonts";
import {
  formatRelativeTime,
  getNotificationMeta,
} from "../../lib/notification-center";

export interface NotificationRowProps {
  notification: NotificationDto;
  onPress: (notification: NotificationDto) => void;
  onMarkRead?: (notification: NotificationDto) => void;
  isExpired?: boolean;
  isNavigating?: boolean;
}

export function NotificationRow({
  notification,
  onPress,
  onMarkRead,
  isExpired,
  isNavigating,
}: NotificationRowProps) {
  const isUnread = notification.readAt === null;
  const meta = getNotificationMeta(notification.type);
  const timeLabel = formatRelativeTime(notification.createdAt);

  return (
    <TouchableOpacity
      activeOpacity={0.7}
      style={[
        styles.container,
        isUnread ? styles.unreadContainer : styles.readContainer,
      ]}
      onPress={() => onPress(notification)}
      accessible={true}
      accessibilityRole="button"
      accessibilityLabel={`${notification.title}, ${notification.body}, ${
        isUnread ? "unread" : "read"
      }`}
      accessibilityHint={
        isExpired
          ? "Item expired or unavailable"
          : "Double tap to open the related view."
      }
    >
      {/* Icon Squircle */}
      <View style={[styles.iconWrapper, { backgroundColor: meta.badgeBg }]}>
        <Icon name={meta.icon} size={20} color={meta.badgeColor} />
      </View>

      {/* Main Content Column */}
      <View style={styles.contentCol}>
        {/* Meta / Tag Row */}
        <View style={styles.metaRow}>
          <View style={[styles.badgeTag, { backgroundColor: meta.badgeBg }]}>
            <Text style={[styles.badgeText, { color: meta.badgeColor }]}>
              {meta.badgeLabel}
            </Text>
          </View>

          <View style={styles.timeWrapper}>
            <Text style={styles.timeText}>{timeLabel}</Text>
            {isUnread && <View style={styles.unreadDot} />}
          </View>
        </View>

        {/* Title */}
        <Text
          style={[
            styles.titleText,
            isUnread ? styles.titleUnread : styles.titleRead,
          ]}
          numberOfLines={2}
        >
          {notification.title}
        </Text>

        {/* Body Text */}
        <Text style={styles.bodyText} numberOfLines={3}>
          {notification.body}
        </Text>

        {/* Expired / Unavailable Warning State */}
        {isExpired && (
          <View style={styles.expiredBanner}>
            <Icon name="alert-triangle" size={14} color={colors.loss} />
            <Text style={styles.expiredText}>
              Resource expired or no longer available
            </Text>
          </View>
        )}
      </View>

      {/* Right Action / Status Cue */}
      <View style={styles.rightActionCol}>
        {isNavigating ? (
          <ActivityIndicator size="small" color={colors.primaryContainer} />
        ) : isUnread && onMarkRead ? (
          <TouchableOpacity
            style={styles.markReadBtn}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            onPress={(e) => {
              e.stopPropagation();
              onMarkRead(notification);
            }}
            accessibilityRole="button"
            accessibilityLabel="Mark notification as read"
          >
            <Icon name="check" size={16} color={colors.onSurfaceVariant} />
          </TouchableOpacity>
        ) : (
          <Icon name="chevron-right" size={18} color={colors.outlineVariant} />
        )}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: radii.md ?? 12,
    marginBottom: spacing.xs ?? 8,
    borderWidth: 1,
  },
  unreadContainer: {
    backgroundColor: colors.surfaceContainerHigh,
    borderColor: "rgba(195, 244, 0, 0.25)",
    borderLeftWidth: 3.5,
    borderLeftColor: colors.primaryContainer,
  },
  readContainer: {
    backgroundColor: colors.surfaceContainerLowest,
    borderColor: colors.borderSubtle,
    opacity: 0.9,
  },
  iconWrapper: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
    marginTop: 2,
  },
  contentCol: {
    flex: 1,
    marginRight: 8,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  badgeTag: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  badgeText: {
    fontSize: 9,
    fontFamily: fontFamily.headline,
    letterSpacing: 0.8,
  },
  timeWrapper: {
    flexDirection: "row",
    alignItems: "center",
  },
  timeText: {
    fontSize: 11,
    color: colors.textMuted,
    fontFamily: fontFamily.body,
  },
  unreadDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: colors.primaryContainer,
    marginLeft: 6,
  },
  titleText: {
    fontSize: 14,
    fontFamily: fontFamily.headline,
    lineHeight: 18,
    marginBottom: 2,
  },
  titleUnread: {
    color: colors.textPrimary,
  },
  titleRead: {
    color: colors.onSurface,
  },
  bodyText: {
    fontSize: 13,
    color: colors.onSurfaceVariant,
    fontFamily: fontFamily.body,
    lineHeight: 18,
  },
  expiredBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.lossBg,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 3,
    marginTop: 6,
    alignSelf: "flex-start",
    gap: 4,
  },
  expiredText: {
    fontSize: 11,
    color: colors.loss,
    fontFamily: fontFamily.bodyMedium,
  },
  rightActionCol: {
    justifyContent: "center",
    alignItems: "center",
    minHeight: 40,
    paddingLeft: 4,
  },
  markReadBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.surfaceContainer,
    alignItems: "center",
    justifyContent: "center",
  },
});
