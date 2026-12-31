import { Icon } from "@/components/ui/icon";
import { PressBounce, raisedSurface } from "@/components/stadium";
import type { NotificationDto } from "@footconnect/shared";
import { colors, stadium } from "@footconnect/ui";
import type { LucideIcon } from "lucide-react-native";
import { Bell, Calendar, CalendarClock, CircleAlert, Medal, ShieldCheck, Swords, TrendingUp, Trophy, Users } from "lucide-react-native";
import * as React from "react";
import { ActivityIndicator, Text, View } from "react-native";
import {
  getNotificationMeta,
  type NotificationIconName,
  type NotificationKind,
} from "../../lib/notification-center";
import { FONT } from "../../theme/font-names";

const ICONS: Record<NotificationIconName, LucideIcon> = {
  swords: Swords,
  calendar: Calendar,
  "calendar-clock": CalendarClock,
  "shield-check": ShieldCheck,
  "trending-up": TrendingUp,
  medal: Medal,
  users: Users,
  trophy: Trophy,
  bell: Bell,
};

/** Each kind's tile colour, from the tokens. Never lime. */
const KIND_COLOR: Record<NotificationKind, string> = {
  challenge: stadium.kindChallenge,
  booking: stadium.kindBooking,
  match: stadium.kindMatch,
  outcome: stadium.kindOutcome,
  elo: stadium.kindElo,
  division: stadium.kindDivision,
  team: stadium.kindTeam,
  tournament: stadium.kindTournament,
  other: stadium.kindOther,
};

/** Why opening a card didn't work: its page is gone, or the app couldn't reach it. */
export type OpenProblem = "gone" | "failed";

/**
 * One notification as a card, and one tap target: tapping opens its page and marks it read. An
 * unread card is raised, with a white dot and NEW, never the dot alone and never lime. It reads
 * as one item: "New, Challenge, Challenge accepted, …, 19:05".
 */
export function NotificationCard({
  notification,
  time,
  problem,
  opening,
  onPress,
}: {
  notification: NotificationDto;
  /** When it arrived: "19:05" in Today and Yesterday, "Tue 8 Dec, 19:05" earlier. */
  time: string;
  problem?: OpenProblem;
  opening?: boolean;
  onPress: (notification: NotificationDto) => void;
}) {
  const unread = notification.readAt === null;
  const meta = getNotificationMeta(notification.type);
  const tint = KIND_COLOR[meta.kind];
  const problemText =
    problem === "gone" ? "This is no longer available." : problem === "failed" ? "Couldn't open this. Try again." : null;
  const label = [unread ? "New" : undefined, meta.word, notification.title, notification.body, time, problemText ?? undefined]
    .filter((part): part is string => Boolean(part))
    .join(", ");

  return (
    <PressBounce
      role="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: opening }}
      disabled={opening}
      onPress={() => onPress(notification)}
      scaleTo={0.98}
      style={[
        unread
          ? raisedSurface
          : { borderRadius: 20, borderWidth: 1, borderColor: colors.borderSubtle, backgroundColor: stadium.fillFaint },
        { flexDirection: "row", gap: 12, padding: 14 },
      ]}
    >
      <View
        style={{
          width: 42,
          height: 42,
          borderRadius: 12,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: `${tint}26`,
          borderWidth: 1,
          borderColor: `${tint}66`,
        }}
      >
        <Icon as={ICONS[meta.icon]} aria-hidden color={tint} size={20} />
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text style={{ flex: 1, fontFamily: FONT.sansSemibold, fontSize: 11, letterSpacing: 1, textTransform: "uppercase", color: colors.textMuted }}>
            {meta.word} · <Text style={{ fontVariant: ["tabular-nums"] }}>{time}</Text>
          </Text>
          {opening ? (
            <ActivityIndicator size="small" color={colors.textPrimary} />
          ) : unread ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.textPrimary }} />
              <Text style={{ fontFamily: FONT.sansBold, fontSize: 11, letterSpacing: 1, color: colors.textPrimary }}>NEW</Text>
            </View>
          ) : null}
        </View>
        <Text
          numberOfLines={2}
          style={{ fontFamily: unread ? FONT.sansSemibold : FONT.sansMedium, fontSize: 16, color: colors.textPrimary }}
        >
          {notification.title}
        </Text>
        {/* The draw's message lists the Team's matches, so a tournament's is never cut. */}
        <Text numberOfLines={meta.kind === "tournament" ? undefined : 3} style={{ fontFamily: FONT.sans, fontSize: 14, lineHeight: 19, color: colors.textSecondary }}>
          {notification.body}
        </Text>
        {problemText ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingTop: 4 }}>
            <Icon as={CircleAlert} aria-hidden color={colors.loss} size={15} />
            <Text style={{ flex: 1, fontFamily: FONT.sansMedium, fontSize: 14, color: colors.loss }}>{problemText}</Text>
          </View>
        ) : null}
      </View>
    </PressBounce>
  );
}
