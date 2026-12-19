/**
 * PROTOTYPE (#207): Notifications behind Home's bell, in the Stadium direction. Throwaway.
 *
 * A "Inbox": the unread count as a scoreboard, then the notifications by day as cards.
 * B "By kind": count tiles for Challenges, Bookings, Matches and Elo that filter the list.
 *
 * Unread is a white dot plus the word NEW, never lime and never the dot alone. A notification
 * opens its page in Home's stack, the tab you're in.
 */
import type { NotificationDto, PaginatedNotifications } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { useNavigation } from "@react-navigation/native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Calendar, CalendarClock, ChevronRight, ShieldCheck, Swords, TrendingUp, Users, type LucideIcon } from "lucide-react-native";
import * as React from "react";
import { ActivityIndicator, RefreshControl, Text, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { Icon } from "@/components/ui/icon";
import { api } from "../../lib/api";
import { getNotificationMeta, groupByDay, resolveNotificationDeepLink, type NotificationIconName } from "../../lib/notification-center";
import { queryKeys } from "../../lib/query-keys";
import { formatClock, formatWhen } from "../../lib/time-words";
import { FONT } from "../../theme/font-names";
import { Card, PageTopBar, StadiumPage, text } from "../prototype-play/kit";
import { PressBounce, tick, useCountUp } from "../prototype-shell/motion";
import { BigNumber, Eyebrow, GhostButton } from "../prototype-shell/parts";

const ICONS: Record<NotificationIconName, LucideIcon> = {
  swords: Swords,
  calendar: Calendar,
  "calendar-clock": CalendarClock,
  "shield-check": ShieldCheck,
  "trending-up": TrendingUp,
  users: Users,
  bell: Bell,
};

/** A tint per kind for the icon tile. Never lime; the icon and the words carry the kind. */
const KIND_TINT: Record<NotificationIconName, string> = {
  swords: "#8a2b3c",
  calendar: "#2b5f8a",
  "calendar-clock": "#2b7a6a",
  "shield-check": "#5e3f8f",
  "trending-up": "#946022",
  users: "#3f4f63",
  bell: "#3f4f63",
};

type Kind = "challenges" | "bookings" | "matches" | "elo" | "other";
const KIND_OF: Record<NotificationIconName, Kind> = {
  swords: "challenges",
  calendar: "bookings",
  "calendar-clock": "matches",
  "shield-check": "bookings",
  "trending-up": "elo",
  users: "other",
  bell: "other",
};
const KIND_TILES: { kind: Kind; label: string; icon: NotificationIconName }[] = [
  { kind: "challenges", label: "Challenges", icon: "swords" },
  { kind: "bookings", label: "Bookings", icon: "calendar" },
  { kind: "matches", label: "Matches", icon: "calendar-clock" },
  { kind: "elo", label: "Elo", icon: "trending-up" },
];

function useNotifications() {
  const nav = useNavigation<any>();
  const queryClient = useQueryClient();
  const [unavailable, setUnavailable] = React.useState<ReadonlySet<string>>(new Set());
  const [openingId, setOpeningId] = React.useState<string | null>(null);
  const list = useQuery<PaginatedNotifications>({
    queryKey: queryKeys.notificationsList,
    queryFn: () => api.getNotifications({ page: 1, pageSize: 50 }),
    refetchInterval: 15000,
  });
  const patch = (fn: (n: NotificationDto) => NotificationDto, unread: (old: number) => number) =>
    queryClient.setQueryData<PaginatedNotifications>(queryKeys.notificationsList, (old) =>
      old ? { ...old, unreadCount: unread(old.unreadCount), items: old.items.map(fn) } : old,
    );
  const markRead = useMutation({
    mutationFn: (id: string) => api.markNotificationRead(id),
    onSuccess: (u) => {
      patch((n) => (n.id === u.id ? { ...n, readAt: u.readAt } : n), (c) => Math.max(0, c - 1));
      void queryClient.invalidateQueries({ queryKey: queryKeys.notifications });
    },
  });
  const markAll = useMutation({
    mutationFn: () => api.markAllNotificationsRead(),
    onSuccess: () => {
      tick();
      const at = new Date().toISOString();
      patch((n) => ({ ...n, readAt: n.readAt ?? at }), () => 0);
      void queryClient.invalidateQueries({ queryKey: queryKeys.notifications });
    },
  });

  const open = async (n: NotificationDto) => {
    if (n.readAt === null) markRead.mutate(n.id);
    const link = resolveNotificationDeepLink(n);
    if (!link) return;
    setOpeningId(n.id);
    try {
      if (link.requiresPreflight && n.resourceId) {
        const ok =
          n.resourceType === "challenge"
            ? await api.getChallenge(n.resourceId)
            : n.resourceType === "match"
              ? await api.getMatch(n.resourceId)
              : n.resourceType === "booking"
                ? await api.getBooking(n.resourceId)
                : true;
        if (!ok) return setUnavailable((s) => new Set(s).add(n.id));
      }
      // PROTOTYPE: the page opens in Home's stack, which registers the loop's pages.
      if (link.screen === "PlayHome") nav.navigate("Play");
      else nav.navigate(link.screen, link.params);
    } catch {
      setUnavailable((s) => new Set(s).add(n.id));
    } finally {
      setOpeningId(null);
    }
  };
  return { list, open, markAll, unavailable, openingId };
}

function NotificationCard({
  n,
  time,
  unavailable,
  opening,
  onPress,
}: {
  n: NotificationDto;
  time: string;
  unavailable: boolean;
  opening: boolean;
  onPress: () => void;
}) {
  const unread = n.readAt === null;
  const kind = getNotificationMeta(n.type).icon;
  const label = [unread ? "New" : undefined, n.title, n.body, time, unavailable ? "No longer available" : undefined].filter(Boolean).join(", ");
  return (
    <PressBounce
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: opening }}
      disabled={opening}
      onPress={onPress}
      style={{
        flexDirection: "row",
        gap: 12,
        padding: 14,
        borderRadius: 18,
        backgroundColor: unread ? colors.surfaceContainerHigh : colors.surfacePanel,
        borderWidth: 1,
        borderColor: unread ? colors.borderStrong : colors.borderDefault,
      }}
    >
      <View style={{ width: 42, height: 42, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: KIND_TINT[kind] }}>
        <Icon as={ICONS[kind]} aria-hidden color={colors.textPrimary} size={20} />
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          {unread ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: colors.textPrimary }} />
              <Text style={{ fontFamily: FONT.sansBold, fontSize: 10.5, letterSpacing: 0.8, color: colors.textPrimary }}>NEW</Text>
            </View>
          ) : null}
          <Text style={[text.muted, { fontVariant: ["tabular-nums"] }]}>{time}</Text>
        </View>
        <Text numberOfLines={2} style={{ fontFamily: unread ? FONT.sansBold : FONT.sansMedium, fontSize: 15.5, color: colors.textPrimary }}>
          {n.title}
        </Text>
        <Text numberOfLines={3} style={[text.body, { fontSize: 14 }]}>
          {n.body}
        </Text>
        {unavailable ? <Text style={[text.muted, { color: colors.alert }]}>This is no longer available.</Text> : null}
      </View>
      <View style={{ justifyContent: "center" }}>
        {opening ? <ActivityIndicator color={colors.textPrimary} /> : <Icon as={ChevronRight} aria-hidden color={colors.textMuted} size={18} />}
      </View>
    </PressBounce>
  );
}

function arrived(n: NotificationDto, earlier: boolean, now: Date) {
  const iso = new Date(n.createdAt).toISOString();
  return earlier ? formatWhen(iso, now) : formatClock(iso);
}

function Groups({ items, d, now }: { items: NotificationDto[]; d: ReturnType<typeof useNotifications>; now: Date }) {
  return (
    <>
      {groupByDay(items, now).map((g) => (
        <View key={g.title} style={{ gap: 10 }}>
          <Text accessibilityRole="header" style={{ fontFamily: FONT.heading, fontSize: 18, color: colors.textSecondary, textTransform: "uppercase" }}>
            {g.title}
          </Text>
          {g.items.map((n, i) => (
            <Animated.View key={n.id} entering={FadeInDown.delay(Math.min(i, 6) * 40).springify().damping(18)}>
              <NotificationCard
                n={n}
                time={arrived(n, g.title === "Earlier", now)}
                unavailable={d.unavailable.has(n.id)}
                opening={d.openingId === n.id}
                onPress={() => void d.open(n)}
              />
            </Animated.View>
          ))}
        </View>
      ))}
    </>
  );
}

function Body({ d, children }: { d: ReturnType<typeof useNotifications>; children: (items: NotificationDto[]) => React.ReactNode }) {
  if (d.list.isPending) return <ActivityIndicator color={colors.brand} style={{ paddingVertical: 40 }} />;
  if (d.list.isError)
    return (
      <Card style={{ gap: 10 }}>
        <Text style={text.strong}>Couldn't load your notifications.</Text>
        <GhostButton label="Try again" onPress={() => void d.list.refetch()} />
      </Card>
    );
  if (d.list.data.items.length === 0)
    return (
      <Card style={{ alignItems: "center", gap: 6, paddingVertical: 28 }}>
        <Icon as={Bell} aria-hidden color={colors.textMuted} size={32} />
        <Text style={text.strong}>No notifications yet</Text>
        <Text style={[text.body, { textAlign: "center" }]}>Challenges, Bookings, scores and Elo changes show up here.</Text>
      </Card>
    );
  return <>{children(d.list.data.items)}</>;
}

function refreshControl(d: ReturnType<typeof useNotifications>) {
  return <RefreshControl refreshing={d.list.isRefetching} onRefresh={() => void d.list.refetch()} tintColor={colors.textPrimary} />;
}

// ---------------------------------------------------------------------------

export function NotificationsInboxA() {
  const d = useNotifications();
  const now = new Date();
  const unread = d.list.data?.unreadCount ?? 0;
  const shown = useCountUp(d.list.data ? unread : null, { from: 0, durationMs: 600 });
  const total = d.list.data?.items.length ?? 0;
  return (
    <StadiumPage topBar={<PageTopBar title="Notifications" />} scroll={{ refreshControl: refreshControl(d) }}>
      <Card style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
        <View accessible accessibilityLabel={`${unread} unread of ${total}`} style={{ flex: 1 }}>
          <Eyebrow>Unread</Eyebrow>
          <BigNumber value={String(shown ?? "–")} unit={`of ${total}`} size={52} />
        </View>
        {unread > 0 ? <GhostButton label="Mark all as read" onPress={() => d.markAll.mutate()} /> : <Text style={text.muted}>You're all caught up</Text>}
      </Card>
      <Body d={d}>{(items) => <Groups items={items} d={d} now={now} />}</Body>
    </StadiumPage>
  );
}

export function NotificationsByKindB() {
  const d = useNotifications();
  const now = new Date();
  const [filter, setFilter] = React.useState<Kind | null>(null);
  const items = d.list.data?.items ?? [];
  const kindOf = (n: NotificationDto) => KIND_OF[getNotificationMeta(n.type).icon];
  const unread = d.list.data?.unreadCount ?? 0;
  return (
    <StadiumPage
      topBar={
        <PageTopBar
          title="Notifications"
          subtitle={unread > 0 ? `${unread} new` : "All read"}
          trailing={
            unread > 0 ? (
              <PressBounce accessibilityRole="button" onPress={() => d.markAll.mutate()} hitSlop={8} style={{ paddingHorizontal: 6, paddingVertical: 8 }}>
                <Text style={text.link}>Mark all read</Text>
              </PressBounce>
            ) : null
          }
        />
      }
      scroll={{ refreshControl: refreshControl(d) }}
    >
      <View accessibilityRole="tablist" style={{ flexDirection: "row", gap: 8 }}>
        {KIND_TILES.map((t) => {
          const of = items.filter((n) => kindOf(n) === t.kind);
          const fresh = of.filter((n) => n.readAt === null).length;
          const on = filter === t.kind;
          return (
            <PressBounce
              key={t.kind}
              haptic
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${t.label}, ${of.length}, ${fresh} new`}
              onPress={() => setFilter(on ? null : t.kind)}
              style={{
                flex: 1,
                paddingVertical: 12,
                paddingHorizontal: 6,
                alignItems: "center",
                gap: 4,
                borderRadius: 16,
                backgroundColor: on ? colors.textPrimary : colors.surfacePanel,
                borderWidth: 1,
                borderColor: on ? colors.textPrimary : colors.borderDefault,
              }}
            >
              <Icon as={ICONS[t.icon]} aria-hidden color={on ? colors.bgBase : colors.textSecondary} size={18} />
              <BigNumber value={String(of.length)} size={28} color={on ? colors.bgBase : colors.textPrimary} />
              <Text numberOfLines={1} style={{ fontFamily: FONT.sansSemibold, fontSize: 11.5, color: on ? colors.bgBase : colors.textSecondary }}>
                {t.label}
              </Text>
              <Text style={{ fontFamily: FONT.sansBold, fontSize: 10, letterSpacing: 0.6, color: on ? colors.bgBase : fresh ? colors.textPrimary : colors.textMuted }}>
                {fresh ? `${fresh} NEW` : " "}
              </Text>
            </PressBounce>
          );
        })}
      </View>
      {filter ? (
        <PressBounce accessibilityRole="button" onPress={() => setFilter(null)} style={{ alignSelf: "flex-start" }}>
          <Text style={text.link}>Showing {KIND_TILES.find((t) => t.kind === filter)!.label} · Show all</Text>
        </PressBounce>
      ) : null}
      <Body d={d}>
        {(all) => {
          const shown = filter ? all.filter((n) => kindOf(n) === filter) : all;
          return shown.length ? (
            <Groups items={shown} d={d} now={now} />
          ) : (
            <Text style={text.body}>Nothing here yet.</Text>
          );
        }}
      </Body>
    </StadiumPage>
  );
}
