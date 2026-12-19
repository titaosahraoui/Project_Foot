/**
 * PROTOTYPE: the Team card sheet, opened from any opponent (Home, Play, Opponents). It replaces the
 * Send challenge screen: another Team at a glance, why it fits your window, an optional message,
 * then "Send challenge" (lime) sends it from here. Once sent, the sheet closes and the challenge's
 * page opens in the tab you're in. "Team page" opens there too.
 */
import { AVAILABILITY_MESSAGE_MAX_LENGTH, type OpponentRecommendation, type TeamAvailability } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { useNavigation, useRoute } from "@react-navigation/native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageSquarePlus } from "lucide-react-native";
import * as React from "react";
import { AccessibilityInfo, Platform, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import Animated, { FadeIn, FadeInDown, ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "@/components/ui/icon";
import { api } from "../../lib/api";
import { FORMAT_LABEL } from "../../lib/booking-flow";
import { describeFit } from "../../lib/fit-words";
import { problemFor } from "../../lib/form-problems";
import { useIdempotencyKey } from "../../lib/idempotency";
import { checkChallengeMessage } from "../../lib/matchmaking-forms";
import { distanceWords } from "../../lib/place-words";
import { queryKeys } from "../../lib/query-keys";
import { recordWords, reliabilityWords } from "../../lib/team-words";
import { formatWhenRange } from "../../lib/time-words";
import { FONT } from "../../theme/font-names";
import { PressBounce, thud } from "../prototype-shell/motion";
import { BigNumber, Eyebrow, GhostButton, LimeButton } from "../prototype-shell/parts";
import { TeamMark } from "../prototype-shell/TeamMark";
import { success } from "./haptics";
import { errorText, Problem, text } from "./kit";

export function TeamCardSendSheet() {
  const nav = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { idempotencyKey } = useIdempotencyKey();
  const { recommendation: o, availability } = useRoute<any>().params as {
    recommendation: OpponentRecommendation;
    availability?: TeamAvailability;
  };
  React.useEffect(() => thud(), []);
  const [writing, setWriting] = React.useState(false);
  const [message, setMessage] = React.useState("");
  const [attempted, setAttempted] = React.useState(false);

  const teamQuery = useQuery({ queryKey: queryKeys.team(o.team.id), queryFn: () => api.getTeam(o.team.id) });
  const board = useQuery({
    queryKey: queryKeys.leaderboard("algiers", { pageSize: 50 }),
    queryFn: () => api.getLeaderboard({ area: "algiers", page: 1, pageSize: 50 }),
  });
  const rank = board.data?.items.find((e) => e.team.id === o.team.id)?.rank;
  const c = teamQuery.data?.competitive;
  const windowMinutes = availability
    ? Math.round((Date.parse(availability.endAt) - Date.parse(availability.startAt)) / 60000)
    : o.explanation.overlapMinutes;
  const check = checkChallengeMessage(message);
  const messageError = attempted && !check.ok ? problemFor(check.problems, "message") : undefined;

  const close = (then: () => void) => {
    nav.goBack();
    setTimeout(then, 280);
  };

  const send = useMutation({
    mutationFn: (input: { message?: string }) =>
      api.createChallenge(
        {
          challengerAvailabilityId: availability!.id,
          opponentAvailabilityId: o.availabilityId,
          challengerTeamId: availability!.teamId,
          opponentTeamId: o.team.id,
          ...input,
        },
        idempotencyKey,
      ),
    onSuccess: (challenge) => {
      success();
      for (const queryKey of [queryKeys.allRecommendations, queryKeys.myAvailability, queryKeys.challengeOutbox(), queryKeys.actionQueue]) {
        void queryClient.invalidateQueries({ queryKey });
      }
      if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibilityWithOptions(`Challenge sent to ${o.team.name}`, { queue: true });
      close(() => nav.navigate("ChallengeDetail", { challengeId: challenge.id }));
    },
    onError: (err) => {
      if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibilityWithOptions(`Couldn't send the challenge. ${errorText(err)}`, { queue: true });
    },
  });

  const submit = () => {
    if (send.isPending || !availability) return;
    setAttempted(true);
    if (!check.ok) return;
    send.mutate(check.input);
  };

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      style={{ backgroundColor: colors.surfacePanel }}
      contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 16, gap: 18 }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <Animated.View entering={ZoomIn.springify().damping(10)}>
          <TeamMark id={o.team.id} name={o.team.name} size={64} />
        </Animated.View>
        <View style={{ flex: 1 }}>
          <Eyebrow>Team card</Eyebrow>
          <Text accessibilityRole="header" numberOfLines={2} style={{ fontFamily: FONT.heading, fontSize: 30, lineHeight: 31, color: colors.textPrimary, textTransform: "uppercase" }}>
            {o.team.name}
          </Text>
        </View>
      </View>

      <Animated.View entering={FadeInDown.delay(80)} style={styles.stats}>
        <Stat label="Elo" value={String(Math.round(o.team.elo))} />
        <Stat label="Rank" value={rank ? `#${rank}` : "—"} />
        <Stat label="W-D-L" value={c ? `${c.wins}-${c.draws}-${c.losses}` : "…"} a11y={c ? recordWords(c).label : undefined} />
        <Stat label="Reliable" value={o.reliability?.percentage != null ? `${o.reliability.percentage}%` : "New"} last />
      </Animated.View>

      <View style={{ gap: 6 }}>
        <Eyebrow>Why it fits your window</Eyebrow>
        <Text style={text.body}>{describeFit(o.explanation, windowMinutes)}</Text>
        <Text style={text.muted}>
          {distanceWords(o.distanceKm)} · {reliabilityWords(o.reliability).detail}
        </Text>
      </View>

      {availability ? (
        <>
          <View style={styles.when}>
            <Eyebrow style={{ fontSize: 10 }}>The challenge</Eyebrow>
            <Text style={text.strong}>
              {formatWhenRange(o.overlappingWindow.startAt, o.overlappingWindow.endAt, new Date())}
            </Text>
            <Text style={text.muted}>{FORMAT_LABEL[o.format]}</Text>
          </View>

          {writing ? (
            <Animated.View entering={FadeIn} style={{ gap: 6 }}>
              <Text nativeID="tc-message" style={[text.strong, { fontSize: 14 }]}>
                Message <Text style={text.muted}>(optional)</Text>
              </Text>
              <TextInput
                autoFocus
                multiline
                aria-labelledby="tc-message"
                accessibilityLabel="Message, optional"
                placeholder={`A note for ${o.team.name}`}
                placeholderTextColor={colors.textMuted}
                maxLength={AVAILABILITY_MESSAGE_MAX_LENGTH + 20}
                value={message}
                onChangeText={setMessage}
                style={[styles.input, messageError ? { borderColor: colors.alert } : null]}
              />
              {messageError ? <Text style={{ fontFamily: FONT.sansMedium, fontSize: 13, color: colors.alert }}>{messageError}</Text> : null}
            </Animated.View>
          ) : (
            <PressBounce accessibilityRole="button" onPress={() => setWriting(true)} style={{ flexDirection: "row", gap: 8, alignItems: "center", alignSelf: "flex-start", minHeight: 44 }}>
              <Icon as={MessageSquarePlus} aria-hidden color={colors.textLink} size={18} />
              <Text style={text.link}>Add a message</Text>
            </PressBounce>
          )}

          <Problem title={send.isError ? "Couldn't send the challenge" : null} detail={errorText(send.error)} />
        </>
      ) : null}

      <View style={{ gap: 10 }}>
        {availability ? <LimeButton label={send.isPending ? "Sending…" : "Send challenge"} onPress={submit} /> : null}
        <GhostButton label="Team page" onPress={() => close(() => nav.navigate("TeamDetail", { teamId: o.team.id }))} />
      </View>
    </ScrollView>
  );
}

function Stat({ label, value, a11y, last }: { label: string; value: string; a11y?: string; last?: boolean }) {
  return (
    <View accessible accessibilityLabel={a11y ?? `${label} ${value}`} style={[styles.stat, !last && styles.statDivider]}>
      <Eyebrow style={{ fontSize: 10 }}>{label}</Eyebrow>
      <BigNumber value={value} size={26} />
    </View>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: "row", borderRadius: 14, backgroundColor: colors.bgSunken, borderWidth: 1, borderColor: colors.borderDefault },
  stat: { flex: 1, alignItems: "center", paddingVertical: 10, gap: 2 },
  statDivider: { borderRightWidth: 1, borderRightColor: colors.borderDefault },
  when: { gap: 2, padding: 12, borderRadius: 14, backgroundColor: "rgba(255,255,255,0.04)", borderWidth: 1, borderColor: colors.borderDefault },
  input: {
    minHeight: 88,
    padding: 12,
    borderRadius: 12,
    textAlignVertical: "top",
    fontFamily: FONT.sans,
    fontSize: 16,
    color: colors.textPrimary,
    backgroundColor: colors.bgSunken,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
});
