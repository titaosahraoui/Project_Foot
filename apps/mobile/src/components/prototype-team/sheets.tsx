/**
 * PROTOTYPE: the Team tab's two sheets, as React Native page sheets (native on iOS).
 *  - Choose a Player: the Captain tapped a position. Each Player is one button, with their card.
 *  - Your Teams: the top bar's one action. Other Teams, Invitations and New Team.
 * A sheet never opens another: each button closes this one before it goes on.
 */
import { colors } from "@footconnect/ui";
import { Check, ChevronRight, Mail, Plus, X } from "lucide-react-native";
import * as React from "react";
import { Modal, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "@/components/ui/icon";
import { getRatingDisplay } from "../../lib/rating-display";
import { isCaptainMember } from "../../lib/team-summary";
import { FONT } from "../../theme/font-names";
import { PressBounce } from "../prototype-shell/motion";
import { Eyebrow, GhostButton } from "../prototype-shell/parts";
import { TeamMark } from "../prototype-shell/TeamMark";
import { PlayerCardView } from "./PlayerCardView";
import type { TeamTabData } from "./useTeamTabData";
import { useTeamVariant } from "./variant";

function SheetFrame({
  open,
  onClose,
  title,
  eyebrow,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  eyebrow?: string;
  children: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={open} onRequestClose={onClose} presentationStyle="pageSheet" animationType="slide">
      <View style={{ flex: 1, backgroundColor: colors.surfacePanel }}>
        <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingTop: 20, paddingBottom: 12, gap: 12 }}>
          <View style={{ flex: 1 }}>
            {eyebrow ? <Eyebrow>{eyebrow}</Eyebrow> : null}
            <Text accessibilityRole="header" style={{ fontFamily: FONT.heading, fontSize: 28, color: colors.textPrimary, textTransform: "uppercase" }}>
              {title}
            </Text>
          </View>
          <PressBounce
            accessibilityRole="button"
            accessibilityLabel="Close"
            onPress={onClose}
            hitSlop={8}
            style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surfaceContainerHighest, alignItems: "center", justifyContent: "center" }}
          >
            <Icon as={X} aria-hidden color={colors.textPrimary} size={18} />
          </PressBounce>
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 24, gap: 10 }}>{children}</ScrollView>
      </View>
    </Modal>
  );
}

export function PickPlayerSheet({ d, positionCode, onClose }: { d: TeamTabData; positionCode: string | null; onClose: () => void }) {
  const { slot } = useTeamVariant();
  const position = d.config.positions.find((p) => p.code === positionCode);
  const where = new Map([...d.draft.entries()].map(([pos, id]) => [id, pos]));
  const hereId = positionCode ? d.draft.get(positionCode) : undefined;
  return (
    <SheetFrame open={Boolean(positionCode)} onClose={onClose} eyebrow={position ? `${position.code} · ${d.config.formationCode}` : undefined} title={position?.label ?? ""}>
      {d.members.map((m) => {
        const at = where.get(m.userId);
        const here = at === positionCode;
        const note = here ? "In this position" : at ? `Now at ${at}. Choosing moves them here` : "On the bench";
        return (
          <PressBounce
            key={m.userId}
            scaleTo={0.98}
            accessibilityRole="radio"
            accessibilityState={{ checked: here }}
            accessibilityLabel={`${m.displayName}${isCaptainMember(m) ? ", Captain" : ""}, ${note}`}
            onPress={() => {
              if (positionCode) d.assign(positionCode, m.userId);
              onClose();
            }}
            style={[styles.pickRow, here && { borderColor: colors.textPrimary }]}
          >
            <View aria-hidden importantForAccessibility="no-hide-descendants">
              <PlayerCardView player={m} slot={slot} size="xs" bench={!at} position={at ? d.config.positions.find((p) => p.code === at) : undefined} />
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text numberOfLines={1} style={styles.rowTitle}>
                {m.displayName}
                {m.userId === d.user?.id ? " (you)" : ""}
              </Text>
              <Text numberOfLines={2} style={styles.muted}>
                {[m.primaryPosition ? `Plays ${m.primaryPosition}` : undefined, note].filter(Boolean).join(" · ")}
              </Text>
            </View>
            {here ? <Icon as={Check} aria-hidden color={colors.textPrimary} size={20} /> : null}
          </PressBounce>
        );
      })}
      {hereId && positionCode ? (
        <GhostButton
          label="Clear position"
          onPress={() => {
            d.clear(positionCode);
            onClose();
          }}
          style={{ marginTop: 6 }}
        />
      ) : null}
    </SheetFrame>
  );
}

export function YourTeamsSheet({ d, open, onClose }: { d: TeamTabData; open: boolean; onClose: () => void }) {
  const close = (then: () => void) => {
    onClose();
    setTimeout(then, 300);
  };
  return (
    <SheetFrame open={open} onClose={onClose} title="Your Teams">
      {d.teams.map((t) => {
        const rating = getRatingDisplay(t.competitive);
        const shown = t.id === d.activeId;
        const captain = t.members.some((m) => m.userId === d.user?.id && isCaptainMember(m));
        return (
          <PressBounce
            key={t.id}
            scaleTo={0.98}
            accessibilityRole="radio"
            accessibilityState={{ checked: shown }}
            accessibilityLabel={`${t.name}, ${rating.isRated ? `${rating.label} Elo` : "Unranked"}${captain ? ", you're the Captain" : ""}`}
            onPress={() => {
              d.pickTeam(t.id);
              onClose();
            }}
            style={[styles.pickRow, shown && { borderColor: colors.textPrimary }]}
          >
            <TeamMark id={t.id} name={t.name} size={38} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text numberOfLines={1} style={styles.rowTitle}>{t.name}</Text>
              <Text style={styles.muted}>
                {rating.isRated ? `${rating.label} Elo` : "Unranked"} · {t.memberCount} Players{captain ? " · Captain" : ""}
              </Text>
            </View>
            {shown ? <Icon as={Check} aria-hidden color={colors.textPrimary} size={20} /> : null}
          </PressBounce>
        );
      })}
      <PressBounce
        scaleTo={0.98}
        accessibilityRole="button"
        accessibilityLabel={d.invitations > 0 ? `Invitations, ${d.invitations} waiting` : "Invitations"}
        onPress={() => close(d.go.invitations)}
        style={styles.linkRow}
      >
        <Icon as={Mail} aria-hidden color={colors.textPrimary} size={20} />
        <Text style={[styles.rowTitle, { flex: 1 }]}>Invitations</Text>
        {d.invitations > 0 ? (
          <View style={{ minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center" }}>
            <Text style={{ fontFamily: FONT.sansBold, fontSize: 12, color: colors.textOnLime }}>{d.invitations}</Text>
          </View>
        ) : null}
        <Icon as={ChevronRight} aria-hidden color={colors.textMuted} size={18} />
      </PressBounce>
      <PressBounce scaleTo={0.98} accessibilityRole="button" onPress={() => close(d.go.createTeam)} style={styles.linkRow}>
        <Icon as={Plus} aria-hidden color={colors.textPrimary} size={20} />
        <Text style={[styles.rowTitle, { flex: 1 }]}>New Team</Text>
        <Icon as={ChevronRight} aria-hidden color={colors.textMuted} size={18} />
      </PressBounce>
    </SheetFrame>
  );
}

const styles = StyleSheet.create({
  pickRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 12,
    borderRadius: 16,
    backgroundColor: colors.surfaceContainerHigh,
    borderWidth: 1,
    borderColor: colors.borderDefault,
  },
  linkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 56,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.borderDefault,
  },
  rowTitle: { fontFamily: FONT.sansSemibold, fontSize: 16, color: colors.textPrimary },
  muted: { fontFamily: FONT.sansMedium, fontSize: 13, color: colors.textMuted },
});
