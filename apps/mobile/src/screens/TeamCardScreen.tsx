import { Button, Crest, Eyebrow, haptics, raisedSurface } from "@/components/stadium";
import { Icon } from "@/components/ui/icon";
import { Textarea } from "@/components/ui/textarea";
import { AVAILABILITY_MESSAGE_MAX_LENGTH } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleAlert, MessageSquarePlus, Swords } from "lucide-react-native";
import * as React from "react";
import { AccessibilityInfo, Platform, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FormField } from "../components/forms";
import { api } from "../lib/api";
import { FORMAT_LABEL } from "../lib/booking-flow";
import { describeFit } from "../lib/fit-words";
import { problemFor } from "../lib/form-problems";
import { useIdempotencyKey } from "../lib/idempotency";
import { checkChallengeMessage } from "../lib/matchmaking-forms";
import { noteWaitStarted } from "../lib/player-activity";
import { queryKeys } from "../lib/query-keys";
import { getRatingDisplay } from "../lib/rating-display";
import { rankWords } from "../lib/standing";
import { level, levelGap, levelLabel } from "../lib/strength-words";
import { recordWords, reliabilityWords } from "../lib/team-words";
import { formatWhenRange } from "../lib/time-words";
import { cn } from "../lib/utils";
import { FONT } from "../theme/font-names";
import type { SharedPagesParamList } from "../navigation";

type Props = NativeStackScreenProps<SharedPagesParamList, "TeamCard">;

/** One number of the card. A `word` in its place ("Unranked") is set smaller, so it fits the cell. */
function Stat({ label, value, spoken, first, word }: { label: string; value: string; spoken: string; first?: boolean; word?: boolean }) {
  return (
    <View
      accessible
      accessibilityLabel={spoken}
      style={{ flex: 1, alignItems: "center", gap: 2, paddingHorizontal: 4, borderLeftWidth: first ? 0 : 1, borderLeftColor: colors.borderSubtle }}
    >
      <Eyebrow>{label}</Eyebrow>
      <Text
        allowFontScaling={false}
        numberOfLines={1}
        adjustsFontSizeToFit
        style={{ fontFamily: FONT.heading, fontSize: word ? 19 : 26, lineHeight: 31, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}
      >
        {value}
      </Text>
    </View>
  );
}

/**
 * The Team card: another Team at a glance (its Strength with the gap to yours, then Elo, Rank, W-D-L
 * and reliability), why it fits your window, and the challenge's time and Format. Send challenge sends from here and opens the
 * challenge in the tab you're in; Team page opens the full page. A native form sheet that never
 * opens another sheet: both buttons replace it.
 */
export function TeamCardScreen({ route, navigation }: Props) {
  const { recommendation, window, yourLevel } = route.params;
  const team = recommendation.team;
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { idempotencyKey } = useIdempotencyKey();
  const [writing, setWriting] = React.useState(false);
  const [message, setMessage] = React.useState("");
  const [attempted, setAttempted] = React.useState(false);
  const now = new Date();

  const ratingQuery = useQuery({ queryKey: queryKeys.teamRating(team.id), queryFn: () => api.getTeamRating(team.id) });

  const { value, unit } = level(team);
  const gap = levelGap(yourLevel, value);
  const rating = ratingQuery.data;
  const elo = rating ? getRatingDisplay(rating) : undefined;
  const rank = rating ? rankWords(rating) : undefined;
  const reliability = reliabilityWords(recommendation.reliability);
  const percentage = recommendation.reliability?.percentage ?? null;
  const windowMinutes = Math.round((Date.parse(window.endAt) - Date.parse(window.startAt)) / 60_000);
  const when = formatWhenRange(recommendation.overlappingWindow.startAt, recommendation.overlappingWindow.endAt, now);
  const format = FORMAT_LABEL[recommendation.format];

  const check = checkChallengeMessage(message);
  const messageError = attempted && !check.ok ? problemFor(check.problems, "message") : undefined;

  const send = useMutation({
    mutationFn: (input: { message?: string }) =>
      api.createChallenge(
        {
          challengerAvailabilityId: window.id,
          opponentAvailabilityId: recommendation.availabilityId,
          challengerTeamId: window.teamId,
          opponentTeamId: team.id,
          ...input,
        },
        idempotencyKey,
      ),
    onSuccess: (challenge) => {
      haptics.success();
      void queryClient.invalidateQueries({ queryKey: queryKeys.allRecommendations });
      void queryClient.invalidateQueries({ queryKey: queryKeys.myAvailability });
      void queryClient.invalidateQueries({ queryKey: queryKeys.challengeOutbox() });
      void queryClient.invalidateQueries({ queryKey: queryKeys.actionQueue });
      noteWaitStarted();
      // The sheet gives way to the challenge's page, in the stack of the tab you're in.
      navigation.replace("ChallengeDetail", { challengeId: challenge.id });
    },
    onError: (err) => {
      if (Platform.OS === "ios") {
        const text = err instanceof Error && err.message ? err.message : "Couldn't send the challenge.";
        AccessibilityInfo.announceForAccessibilityWithOptions(text, { queue: true });
      }
    },
  });

  const submit = () => {
    if (send.isPending) return;
    setAttempted(true);
    if (!check.ok) return;
    send.mutate(check.input);
  };

  return (
    <ScrollView
      className="bg-background"
      keyboardShouldPersistTaps="handled"
      // iOS: the message field and the buttons under it stay above the keyboard.
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={{ padding: 20, paddingBottom: Math.max(insets.bottom, 16) + 8, gap: 18 }}
    >
      <View accessible accessibilityRole="header" accessibilityLabel={`${team.name}, Team card`} style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <Crest teamId={team.id} name={team.name} size={60} />
        <View style={{ flex: 1, gap: 2 }}>
          <Eyebrow>Team card</Eyebrow>
          <Text
            numberOfLines={2}
            style={{ fontFamily: FONT.heading, fontSize: 30, lineHeight: 31, textTransform: "uppercase", color: colors.textPrimary }}
          >
            {team.name}
          </Text>
        </View>
      </View>

      <View style={[raisedSurface, { paddingVertical: 14, gap: 14 }]}>
        <View accessible accessibilityLabel={levelLabel(team, yourLevel)} style={{ alignItems: "center", gap: 2 }}>
          <Eyebrow>{unit}</Eyebrow>
          <Text
            allowFontScaling={false}
            style={{ fontFamily: FONT.heading, fontSize: 56, lineHeight: 58, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}
          >
            {value}
          </Text>
          {gap ? (
            <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 15, color: colors.textSecondary, fontVariant: ["tabular-nums"] }}>{gap}</Text>
          ) : null}
        </View>
        <View style={{ flexDirection: "row" }}>
          {/* Against an API that sends no Strength, the Elo is the number above. */}
          {unit === "Strength" ? (
            <Stat
              first
              label="Elo"
              value={elo?.label ?? "…"}
              word={elo?.isRated === false}
              spoken={!elo ? "Elo loading" : elo.isRated ? `Elo ${elo.label}` : "Unranked, no Elo yet"}
            />
          ) : null}
          <Stat first={unit === "Elo"} label="Rank" value={rank?.value ?? "…"} spoken={rank?.label ?? "Rank loading"} />
          <Stat
            label="W-D-L"
            value={rating ? `${rating.wins}-${rating.draws}-${rating.losses}` : "…"}
            spoken={rating ? `Record: ${recordWords(rating).label}` : "Record loading"}
          />
          <Stat
            label="Reliable"
            value={percentage === null ? "New" : `${percentage}%`}
            spoken={percentage === null ? "New Team, no completed match yet" : `${percentage}% reliable`}
          />
        </View>
      </View>

      <View accessible style={{ gap: 6 }}>
        <Eyebrow>Why it fits your window</Eyebrow>
        <Text style={{ fontFamily: FONT.sans, fontSize: 15, lineHeight: 21, color: colors.textPrimary }}>
          {describeFit(recommendation.explanation, windowMinutes)}
        </Text>
        <Text style={{ fontFamily: FONT.sansMedium, fontSize: 13, color: colors.textSecondary }}>
          {reliability.detail}
        </Text>
      </View>

      <View accessible accessibilityLabel={`The challenge: ${when}, ${format}`} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Icon as={Swords} aria-hidden color={colors.textSecondary} size={20} />
        <View style={{ flex: 1, gap: 2 }}>
          <Eyebrow>The challenge</Eyebrow>
          <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 15, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>{when}</Text>
          <Text style={{ fontFamily: FONT.sansMedium, fontSize: 13, color: colors.textSecondary }}>{format}</Text>
        </View>
      </View>

      {writing ? (
        <FormField label="Message" nativeID="team-card-message" optional error={messageError}>
          <Textarea
            autoFocus
            aria-labelledby="team-card-message"
            accessibilityLabel={Platform.OS === "ios" ? "Message, optional" : undefined}
            aria-invalid={messageError ? true : undefined}
            className={cn(messageError && "border-destructive")}
            placeholder={`A note for ${team.name}`}
            placeholderTextColorClassName="accent-muted-foreground"
            maxLength={AVAILABILITY_MESSAGE_MAX_LENGTH + 20}
            value={message}
            onChangeText={setMessage}
          />
        </FormField>
      ) : (
        <Button variant="plain" label="Add a message" icon={MessageSquarePlus} onPress={() => setWriting(true)} style={{ alignSelf: "flex-start" }} />
      )}

      <View accessibilityLiveRegion="polite" collapsable={false}>
        {send.isError ? (
          <View style={{ flexDirection: "row", gap: 10, padding: 12, borderRadius: 14, backgroundColor: colors.lossBg }}>
            <Icon as={CircleAlert} aria-hidden color={colors.loss} size={18} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 15, color: colors.textPrimary }}>Couldn't send the challenge</Text>
              <Text style={{ fontFamily: FONT.sans, fontSize: 14, color: colors.textSecondary }}>
                {send.error instanceof Error && send.error.message ? send.error.message : "Check your connection and try again."}
              </Text>
            </View>
          </View>
        ) : null}
      </View>

      <View style={{ gap: 10 }}>
        <Button variant="lime" label="Send challenge" haptic="none" busy={send.isPending} onPress={submit} />
        <Button variant="outline" label="Team page" onPress={() => navigation.replace("TeamDetail", { teamId: team.id })} />
      </View>
    </ScrollView>
  );
}
