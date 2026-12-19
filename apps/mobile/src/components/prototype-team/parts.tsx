/** PROTOTYPE: the pieces the three Team tab variants share. Throwaway. */
import type { FormatCode, PlayerCard } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { GlassView } from "expo-glass-effect";
import { ChevronDown, ChevronRight, MapPin, Shirt } from "lucide-react-native";
import * as React from "react";
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { FadeInDown, ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { StatusBadge } from "@/components/screen";
import { Icon } from "@/components/ui/icon";
import { FORMAT_LABEL } from "../../lib/booking-flow";
import { getRatingDisplay } from "../../lib/rating-display";
import { isCaptainMember } from "../../lib/team-summary";
import { recordWords } from "../../lib/team-words";
import { formatClock, formatDay } from "../../lib/time-words";
import { FONT } from "../../theme/font-names";
import { CaptainActions } from "../team/CaptainActions";
import { PlayerAvatar } from "../team/PlayerAvatar";
import type { TacticalPosition } from "../team/FormationBoard";
import { PressBounce, useCountUp } from "../prototype-shell/motion";
import { BigNumber, Delta, Eyebrow, FormStrip, GhostButton, LimeButton, Panel, resultLetter } from "../prototype-shell/parts";
import { glassAvailable } from "../prototype-shell/tab-bars";
import { TeamMark } from "../prototype-shell/TeamMark";
import { cardLabel, PlayerCardView, type CardSize } from "./PlayerCardView";
import type { TeamTabData } from "./useTeamTabData";
import { FORMATS } from "./useTeamTabData";
import { useTeamVariant } from "./variant";

export const TOP_BAR = 60;

/** The glass strip on top: the Team's mark and name, and the one action, "Your Teams". */
export function TeamTopBar({ d, onYourTeams }: { d: TeamTabData; onYourTeams: () => void }) {
  const insets = useSafeAreaInsets();
  const team = d.team;
  return (
    <View style={{ position: "absolute", top: 0, left: 0, right: 0, height: insets.top + TOP_BAR }}>
      {glassAvailable() ? (
        <GlassView glassEffectStyle="regular" colorScheme="dark" tintColor="rgba(10,15,10,0.4)" style={StyleSheet.absoluteFill} />
      ) : (
        <View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: "rgba(10,15,10,0.88)", borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.borderDefault },
          ]}
        />
      )}
      <View style={{ position: "absolute", left: 16, right: 12, bottom: 8, flexDirection: "row", alignItems: "center", gap: 10 }}>
        {team ? <TeamMark id={team.id} name={team.name} size={34} /> : null}
        <View style={{ flex: 1 }}>
          <Text
            accessibilityRole="header"
            numberOfLines={1}
            style={{ fontFamily: FONT.heading, fontSize: 22, color: colors.textPrimary, textTransform: "uppercase" }}
          >
            {team?.name ?? "Team"}
          </Text>
          {team ? (
            <Text numberOfLines={1} style={{ fontFamily: FONT.sansSemibold, fontSize: 12, color: colors.textSecondary }}>
              {team.members.length} Players{d.viewerIsCaptain ? "  ·  You're the Captain" : ""}
            </Text>
          ) : null}
        </View>
        <PressBounce
          haptic
          accessibilityRole="button"
          accessibilityLabel={d.invitations > 0 ? `Your Teams, ${d.invitations} invitations` : "Your Teams"}
          onPress={onYourTeams}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 4,
            height: 36,
            paddingHorizontal: 12,
            borderRadius: 18,
            backgroundColor: colors.surfaceContainerHigh,
            borderWidth: 1,
            borderColor: colors.borderDefault,
          }}
        >
          <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 13, color: colors.textPrimary }}>Your Teams</Text>
          <Icon as={ChevronDown} aria-hidden color={colors.textPrimary} size={15} />
          {d.invitations > 0 ? (
            <Animated.View
              key={d.invitations}
              entering={ZoomIn.springify().damping(9)}
              style={{
                position: "absolute",
                top: -5,
                right: -4,
                minWidth: 17,
                height: 17,
                borderRadius: 9,
                paddingHorizontal: 4,
                backgroundColor: colors.brand,
                alignItems: "center",
                justifyContent: "center",
                borderWidth: 2,
                borderColor: colors.bgBase,
              }}
            >
              <Text allowFontScaling={false} style={{ fontFamily: FONT.sansBold, fontSize: 9.5, color: colors.textOnLime }}>
                {d.invitations}
              </Text>
            </Animated.View>
          ) : null}
        </PressBounce>
      </View>
    </View>
  );
}

/** The standing as a scoreboard: Elo is the one big number, then rank, record and reliability. */
export function Standing({ d, compact = false }: { d: TeamTabData; compact?: boolean }) {
  const team = d.team!;
  const rating = getRatingDisplay(team.competitive);
  const elo = useCountUp(rating.value);
  const latest = d.history[0];
  const record = recordWords(team.competitive);
  if (compact) {
    return (
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Tile label="Elo" value={rating.isRated ? String(elo ?? "") : "—"} big onPress={d.go.leaderboard} />
        <Tile label="Algiers" value={d.rank ? `#${d.rank}` : "—"} onPress={d.go.leaderboard} />
        <Tile label="Record" value={`${team.competitive.wins}-${team.competitive.draws}-${team.competitive.losses}`} a11y={record.label} />
        <Tile label="Reliable" value={d.reliability?.percentage != null ? `${d.reliability.percentage}%` : "New"} />
      </View>
    );
  }
  return (
    <PressBounce
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={`${rating.isRated ? `${rating.label} Elo` : "Unranked"}, ${d.rank ? `number ${d.rank} in Algiers` : "not ranked yet"}, ${record.label}. Open the Leaderboard`}
      onPress={d.go.leaderboard}
      style={styles.hero}
    >
      <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" }}>
        <View>
          <Eyebrow>Team Elo</Eyebrow>
          <BigNumber value={rating.isRated ? String(elo ?? "") : "—"} size={64} />
          {latest ? <Delta value={latest.ratingChange} /> : <Text style={styles.muted}>No verified match yet</Text>}
        </View>
        <View style={{ alignItems: "flex-end", gap: 2 }}>
          <Eyebrow>Algiers</Eyebrow>
          <BigNumber value={d.rank ? `#${d.rank}` : "—"} size={40} />
          <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
            <Text style={styles.link}>Leaderboard</Text>
            <Icon as={ChevronRight} aria-hidden color={colors.textLink} size={14} />
          </View>
        </View>
      </View>
      <View style={{ height: 1, backgroundColor: colors.borderSubtle }} />
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <View style={{ gap: 4 }}>
          <Eyebrow>Form</Eyebrow>
          {d.history.length > 0 ? (
            <FormStrip results={d.history.slice(0, 5).reverse().map((h) => resultLetter(h.actualScore))} />
          ) : (
            <Text style={styles.muted}>—</Text>
          )}
        </View>
        <View style={{ gap: 4, alignItems: "center" }}>
          <Eyebrow>Record</Eyebrow>
          <Text style={styles.stat}>
            {team.competitive.wins}-{team.competitive.draws}-{team.competitive.losses}
          </Text>
        </View>
        <View style={{ gap: 4, alignItems: "flex-end" }}>
          <Eyebrow>Reliable</Eyebrow>
          <Text style={styles.stat}>{d.reliability?.percentage != null ? `${d.reliability.percentage}%` : "New"}</Text>
        </View>
      </View>
    </PressBounce>
  );
}

function Tile({ label, value, big = false, a11y, onPress }: { label: string; value: string; big?: boolean; a11y?: string; onPress?: () => void }) {
  const body = (
    <>
      <Eyebrow style={{ fontSize: 9.5 }}>{label}</Eyebrow>
      <Text allowFontScaling={false} style={{ fontFamily: FONT.heading, fontSize: big ? 30 : 22, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>
        {value}
      </Text>
    </>
  );
  const style = [styles.tile, big && { flex: 1.35 }];
  return onPress ? (
    <PressBounce accessibilityRole="button" accessibilityLabel={`${label} ${a11y ?? value}. Open the Leaderboard`} onPress={onPress} style={style}>
      {body}
    </PressBounce>
  ) : (
    <View accessible accessibilityLabel={`${label} ${a11y ?? value}`} style={style}>
      {body}
    </View>
  );
}

/** The three Formats. The tab opens on the next match's Format, otherwise the last saved one. */
export function FormatChips({ d, style }: { d: TeamTabData; style?: StyleProp<ViewStyle> }) {
  return (
    <View accessibilityRole="tablist" style={[{ flexDirection: "row", gap: 6 }, style]}>
      {FORMATS.map((f) => {
        const on = f === d.format;
        const saved = d.lineupsQuery.data?.some((l) => l.format === f);
        return (
          <PressBounce
            key={f}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${FORMAT_LABEL[f] ?? f}${saved ? ", Lineup saved" : ", no Lineup yet"}`}
            onPress={() => d.setFormat(f as FormatCode)}
            style={{
              height: 30,
              paddingHorizontal: 11,
              borderRadius: 15,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: on ? colors.textPrimary : "rgba(255,255,255,0.06)",
              borderWidth: 1,
              borderColor: on ? colors.textPrimary : colors.borderDefault,
            }}
          >
            <Text style={{ fontFamily: FONT.sansBold, fontSize: 12.5, color: on ? colors.bgBase : colors.textPrimary }}>
              {FORMAT_LABEL[f] ?? f}
            </Text>
          </PressBounce>
        );
      })}
    </View>
  );
}

/** One position on the Lineup: a card that the Captain taps, or a read-only card. */
export function LineupSlot({
  d,
  position,
  size,
  onPick,
  selected = false,
  style,
}: {
  d: TeamTabData;
  position: TacticalPosition;
  size: CardSize;
  onPick: (code: string) => void;
  selected?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { slot } = useTeamVariant();
  const userId = d.draft.get(position.code);
  const player = userId ? d.memberById.get(userId) : undefined;
  const label = cardLabel({ position, player, slot, editable: d.canEdit });
  const card = (
    <Animated.View key={userId ?? "empty"} entering={ZoomIn.springify().damping(12)}>
      <PlayerCardView player={player} position={position} slot={slot} size={size} editable={d.canEdit} selected={selected} />
    </Animated.View>
  );
  return d.canEdit ? (
    <PressBounce accessibilityRole="button" accessibilityLabel={label} onPress={() => onPick(position.code)} style={style}>
      {card}
    </PressBounce>
  ) : (
    <View accessible accessibilityLabel={label} style={style}>
      {card}
    </View>
  );
}

/** Players who aren't in the Lineup, on a bench row. */
export function BenchRow({ d, size = "sm", title = "Bench" }: { d: TeamTabData; size?: CardSize; title?: string }) {
  const { slot } = useTeamVariant();
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
        <Text accessibilityRole="header" style={styles.section}>{title}</Text>
        <Text style={{ fontFamily: FONT.heading, fontSize: 18, color: colors.textSecondary }}>{d.bench.length}</Text>
      </View>
      {d.bench.length === 0 ? (
        <Text style={styles.muted}>Every Player is in the Lineup.</Text>
      ) : (
        <Animated.ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 16 }}>
          {d.bench.map((m) => (
            <View key={m.userId} accessible accessibilityLabel={cardLabel({ player: m, slot, bench: true })}>
              <PlayerCardView player={m} slot={slot} size={size} bench />
            </View>
          ))}
        </Animated.ScrollView>
      )}
    </View>
  );
}

/** What the Captain still needs before saving, and the screen's one lime button when there's a change. */
export function LineupStatus({ d, style }: { d: TeamTabData; style?: StyleProp<ViewStyle> }) {
  if (!d.canEdit) {
    return (
      <Text style={[styles.muted, style]}>
        {d.savedLineup ? `The Captain's ${d.config.formationCode} Lineup.` : "The Captain hasn't set a Lineup for this Format yet."}
      </Text>
    );
  }
  const empty = d.draft.size === 0;
  return (
    <View style={[{ gap: 10 }, style]}>
      <View accessibilityLiveRegion="polite" collapsable={false}>
        <Text style={styles.body}>
          {d.justSaved ? "Lineup saved." : d.dirty ? d.progress.text : d.savedLineup ? "Tap a position to change its Player." : "Tap a position to choose a Player."}
        </Text>
        {d.save.isError ? <Text style={{ fontFamily: FONT.sansMedium, fontSize: 13, color: colors.loss }}>Couldn't save the Lineup. Try again.</Text> : null}
      </View>
      {empty && d.members.length >= d.config.playerCount ? (
        <GhostButton label="Fill from positions" icon={Shirt} onPress={d.fillFromPositions} />
      ) : null}
    </View>
  );
}

/** The lime Save button floats above the tab bar while the draft differs from the saved Lineup. */
export function SaveBar({ d, bottom }: { d: TeamTabData; bottom: number }) {
  if (!d.canEdit || !d.dirty) return null;
  return (
    <Animated.View entering={FadeInDown.springify().damping(14)} style={{ position: "absolute", left: 16, right: 16, bottom }}>
      <LimeButton
        label={d.save.isPending ? "Saving…" : d.progress.ready ? "Save Lineup" : d.progress.text}
        onPress={() => {
          if (d.progress.ready && !d.save.isPending) d.save.mutate();
        }}
        style={!d.progress.ready ? { opacity: 0.55 } : undefined}
      />
    </Animated.View>
  );
}

export function NextMatchCard({ d }: { d: TeamTabData }) {
  const m = d.nextMatch;
  return (
    <View style={{ gap: 10 }}>
      <Text accessibilityRole="header" style={styles.section}>Next match</Text>
      {m ? (
        <PressBounce
          scaleTo={0.98}
          accessibilityRole="button"
          accessibilityLabel={`${m.homeTeam.name} v ${m.awayTeam.name}, ${formatDay(m.startAt, new Date())} at ${formatClock(m.startAt)}, ${m.pitch.name}. Open the match`}
          onPress={() => d.go.match(m)}
          style={styles.card}
        >
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Eyebrow style={{ color: colors.textSecondary }}>{formatDay(m.startAt, new Date())}</Eyebrow>
            <StatusBadge kind="confirmed" />
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginVertical: 10 }}>
            <Side id={m.homeTeamId} name={m.homeTeam.name} />
            <View style={{ alignItems: "center" }}>
              <BigNumber value={formatClock(m.startAt)} size={34} />
              <Text style={styles.muted}>{FORMAT_LABEL[m.format] ?? m.format}</Text>
            </View>
            <Side id={m.awayTeamId} name={m.awayTeam.name} />
          </View>
          <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
            <Icon as={MapPin} aria-hidden color={colors.textMuted} size={14} />
            <Text numberOfLines={1} style={[styles.muted, { flex: 1 }]}>{m.pitch.name}</Text>
          </View>
        </PressBounce>
      ) : (
        <View style={styles.card}>
          <Text style={styles.body}>No match booked yet.</Text>
        </View>
      )}
    </View>
  );
}

function Side({ id, name }: { id: string; name: string }) {
  return (
    <View style={{ width: 92, alignItems: "center", gap: 6 }}>
      <TeamMark id={id} name={name} size={38} />
      <Text numberOfLines={2} style={{ fontFamily: FONT.sansSemibold, fontSize: 12.5, color: colors.textPrimary, textAlign: "center" }}>
        {name}
      </Text>
    </View>
  );
}

/** The roster stays below as a list, for screen readers and for anyone who wants plain rows. */
export function RosterPanel({ d }: { d: TeamTabData }) {
  const where = new Map([...d.draft.entries()].map(([pos, id]) => [id, pos]));
  return (
    <Panel title="Roster" count={d.members.length}>
      {d.members.map((m: PlayerCard) => {
        const at = where.get(m.userId);
        const meta = [
          isCaptainMember(m) ? "Captain" : undefined,
          at ? `Lineup: ${at}` : "Bench",
          m.verifiedAppearances === 1 ? "1 match" : `${m.verifiedAppearances} matches`,
        ].filter(Boolean) as string[];
        const name = m.userId === d.user?.id ? `${m.displayName} (you)` : m.displayName;
        return (
          <View key={m.userId} accessible accessibilityLabel={[name, ...meta].join(", ")} style={styles.row}>
            <PlayerAvatar name={m.displayName} uri={m.avatarUrl} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text numberOfLines={1} style={styles.rowTitle}>{name}</Text>
              <Text numberOfLines={1} style={styles.muted}>{meta.join(" · ")}</Text>
            </View>
          </View>
        );
      })}
    </Panel>
  );
}

/** The Captain's grouped actions, as Spec 15 built them, in a titled panel. */
export function CaptainPanel({ d }: { d: TeamTabData }) {
  if (!d.viewerIsCaptain || !d.team || !d.user) return null;
  return (
    <Panel title="Captain's actions">
      <View style={{ paddingHorizontal: 16, paddingBottom: 16 }}>
        <CaptainActions team={d.team} viewerId={d.user.id} />
      </View>
    </Panel>
  );
}

export function NoTeam({ d }: { d: TeamTabData }) {
  return (
    <View style={{ gap: 14, paddingTop: 20 }}>
      <BigNumber value="NO TEAM YET" size={40} />
      <Text style={styles.body}>Create a Team to set a Lineup and play ranked matches, or join one from an invitation.</Text>
      <LimeButton label="Create a Team" onPress={d.go.createTeam} />
      <GhostButton label={d.invitations > 0 ? `Invitations · ${d.invitations} waiting` : "Invitations"} onPress={d.go.invitations} />
    </View>
  );
}

export const styles = StyleSheet.create({
  hero: {
    padding: 18,
    borderRadius: 22,
    backgroundColor: "rgba(21,25,22,0.9)",
    borderWidth: 1,
    borderColor: colors.borderDefault,
    shadowColor: "#000",
    shadowOpacity: 0.6,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 12 },
    gap: 14,
  },
  tile: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 14,
    backgroundColor: "rgba(21,25,22,0.9)",
    borderWidth: 1,
    borderColor: colors.borderDefault,
    gap: 2,
  },
  card: {
    padding: 16,
    borderRadius: 22,
    backgroundColor: colors.surfacePanel,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    shadowColor: "#000",
    shadowOpacity: 0.55,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 10 },
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderSubtle,
  },
  section: { fontFamily: FONT.heading, fontSize: 22, letterSpacing: 0.4, color: colors.textPrimary, textTransform: "uppercase" },
  stat: { fontFamily: FONT.heading, fontSize: 20, color: colors.textPrimary },
  body: { fontFamily: FONT.sans, fontSize: 15, lineHeight: 21, color: colors.textSecondary },
  muted: { fontFamily: FONT.sansMedium, fontSize: 13, color: colors.textMuted },
  link: { fontFamily: FONT.sansSemibold, fontSize: 13, color: colors.textLink },
  rowTitle: { fontFamily: FONT.sansSemibold, fontSize: 16, color: colors.textPrimary },
});
