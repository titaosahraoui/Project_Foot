/**
 * PROTOTYPE: the score sheet in the Stadium direction. A native form sheet.
 * Both crests face each other with a big score under each. Tap a score to type it (the number pad
 * opens: this is the keyboard check), or use − and +. The sheet reads the score back in words
 * before the lime "Submit the score". The others' scores stay hidden, as today.
 */
import { colors } from "@footconnect/ui";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Minus, Plus } from "lucide-react-native";
import * as React from "react";
import { AccessibilityInfo, ActivityIndicator, Platform, ScrollView, Text, TextInput, View } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "@/components/ui/icon";
import { useMatch } from "../match";
import { api } from "../../lib/api";
import { useIdempotencyKey } from "../../lib/idempotency";
import { checkScore } from "../../lib/match-forms";
import { queryKeys } from "../../lib/query-keys";
import { formatWhenRange } from "../../lib/time-words";
import type { PlayStackParamList } from "../../navigation";
import { FONT } from "../../theme/font-names";
import { PressBounce, tick } from "../prototype-shell/motion";
import { Eyebrow, GhostButton, LimeButton } from "../prototype-shell/parts";
import { TeamMark } from "../prototype-shell/TeamMark";
import { success } from "./haptics";
import { errorText, Problem, text } from "./kit";

type Props = NativeStackScreenProps<PlayStackParamList, "SubmitScore">;

const MAX = 99;

export function ScoreSheet({ route, navigation }: Props) {
  const { matchId } = route.params;
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { idempotencyKey } = useIdempotencyKey();
  const [home, setHome] = React.useState(0);
  const [away, setAway] = React.useState(0);
  const matchQuery = useMatch(matchId);
  const match = matchQuery.data;

  const submit = useMutation({
    mutationFn: (input: { homeScore: number; awayScore: number }) => api.submitMatchResult(matchId, input, idempotencyKey),
    onSettled: () =>
      Promise.all(
        [queryKeys.match(matchId), queryKeys.matchResult(matchId), queryKeys.actionQueue, queryKeys.myMatches()].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      ),
    onSuccess: () => {
      success();
      navigation.goBack();
    },
    onError: (err) => {
      if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibilityWithOptions(`Couldn't submit the score. ${errorText(err)}`, { queue: true });
    },
  });

  if (!match) {
    return (
      <View style={{ padding: 32, backgroundColor: colors.surfacePanel }}>
        <ActivityIndicator color={colors.brand} />
      </View>
    );
  }

  const send = () => {
    const checked = checkScore({ home, away });
    if (checked.ok) submit.mutate(checked.input);
  };
  const words =
    home === away ? `A ${home}–${away} draw` : `${home > away ? match.homeTeam.name : match.awayTeam.name} win ${Math.max(home, away)}–${Math.min(home, away)}`;

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      style={{ backgroundColor: colors.surfacePanel }}
      contentContainerStyle={{ padding: 20, paddingBottom: Math.max(insets.bottom, 16) + 8, gap: 18 }}
    >
      <View style={{ gap: 2 }}>
        <Eyebrow>Full time</Eyebrow>
        <Text accessibilityRole="header" style={{ fontFamily: FONT.heading, fontSize: 28, color: colors.textPrimary, textTransform: "uppercase" }}>
          Submit the score
        </Text>
        <Text style={text.muted}>{formatWhenRange(match.startAt, match.endAt, new Date())}</Text>
      </View>

      <Problem title={submit.isError ? "Couldn't submit the score" : null} detail={errorText(submit.error)} />

      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
        <ScoreSide id={match.homeTeamId} name={match.homeTeam.name} value={home} onChange={setHome} />
        <Text aria-hidden style={{ fontFamily: FONT.heading, fontSize: 40, color: colors.textMuted, marginTop: 140 }}>–</Text>
        <ScoreSide id={match.awayTeamId} name={match.awayTeam.name} value={away} onChange={setAway} />
      </View>

      <View accessibilityLiveRegion="polite" collapsable={false} style={{ alignItems: "center" }}>
        <Text style={[text.strong, { fontSize: 16 }]}>{words}</Text>
      </View>

      <Text style={[text.body, { fontSize: 14 }]}>
        The other Captain and the Pitch Owner submit theirs too. You see the score once two of you agree.
      </Text>

      <View style={{ gap: 8 }}>
        <LimeButton label={submit.isPending ? "Submitting…" : "Submit the score"} onPress={send} />
        <GhostButton label="Not now" onPress={() => navigation.goBack()} />
      </View>
    </ScrollView>
  );
}

function ScoreSide({ id, name, value, onChange }: { id: string; name: string; value: number; onChange: (n: number) => void }) {
  const reduce = useReducedMotion();
  const pop = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  const [draft, setDraft] = React.useState<string | null>(null);
  const set = (n: number) => {
    const next = Math.min(MAX, Math.max(0, n));
    if (next !== value) {
      tick();
      if (!reduce) pop.value = withSequence(withSpring(1.15, { damping: 8, stiffness: 500 }), withSpring(1));
    }
    onChange(next);
  };
  return (
    <View
      accessible={false}
      style={{ flex: 1, alignItems: "center", gap: 10 }}
    >
      <TeamMark id={id} name={name} size={52} />
      <Text numberOfLines={2} style={{ fontFamily: FONT.heading, fontSize: 16, lineHeight: 17, color: colors.textPrimary, textAlign: "center", textTransform: "uppercase", minHeight: 34 }}>
        {name}
      </Text>
      <Animated.View style={style}>
        <TextInput
          accessibilityLabel={`${name} score`}
          aria-label={`${name} score`}
          keyboardType="number-pad"
          returnKeyType="done"
          maxLength={2}
          selectTextOnFocus
          value={draft ?? String(value)}
          onFocus={() => setDraft(String(value))}
          onChangeText={(t) => setDraft(t.replace(/[^0-9]/g, ""))}
          onBlur={() => {
            if (draft !== null) set(draft === "" ? 0 : Number(draft));
            setDraft(null);
          }}
          onSubmitEditing={() => {
            if (draft !== null) set(draft === "" ? 0 : Number(draft));
            setDraft(null);
          }}
          style={{
            width: 112,
            height: 104,
            borderRadius: 20,
            textAlign: "center",
            fontFamily: FONT.heading,
            fontSize: 76,
            color: colors.textPrimary,
            backgroundColor: colors.bgSunken,
            borderWidth: 1,
            borderColor: colors.borderStrong,
            paddingVertical: 0,
            fontVariant: ["tabular-nums"],
          }}
        />
      </Animated.View>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Step icon={Minus} label={`One less for ${name}`} disabled={value <= 0} onPress={() => set(value - 1)} />
        <Step icon={Plus} label={`One more for ${name}`} disabled={value >= MAX} onPress={() => set(value + 1)} />
      </View>
    </View>
  );
}

function Step({ icon, label, onPress, disabled }: { icon: typeof Plus; label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <PressBounce
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{
        width: 50,
        height: 46,
        borderRadius: 14,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(255,255,255,0.05)",
        borderWidth: 1,
        borderColor: colors.borderStrong,
        opacity: disabled ? 0.4 : 1,
      }}
    >
      <Icon as={icon} aria-hidden color={colors.textPrimary} size={20} />
    </PressBounce>
  );
}
