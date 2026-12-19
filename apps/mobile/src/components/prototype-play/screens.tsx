/**
 * PROTOTYPE: the screens App.tsx mounts. Each picks its variant from the switcher; "0" renders
 * Spec 15's screen unchanged. Stadium variants hide the native header and draw a glass one.
 */
import { colors } from "@footconnect/ui";
import { useNavigation, useRoute } from "@react-navigation/native";
import * as React from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { ChallengeDetailScreen } from "../../screens/ChallengeDetailScreen";
import { MatchDetailScreen } from "../../screens/MatchDetailScreen";
import { PlayScreen } from "../../screens/PlayScreen";
import { SubmitScoreScreen } from "../../screens/SubmitScoreScreen";
import { StadiumBackdrop } from "../prototype-shell/Backdrop";
import { GhostButton } from "../prototype-shell/parts";
import { ChallengeTicket, ChallengeVersus } from "./ChallengeStadium";
import { text } from "./kit";
import { MatchCentre, MatchScoreboard } from "./MatchStadium";
import { PlayBoard, PlayHub } from "./PlayStadium";
import { ScoreSheet } from "./ScoreSheet";
import { PlaySwitcher } from "./Switcher";
import { useChallengeModel } from "./useChallengeModel";
import { useMatchModel } from "./useMatchModel";
import { usePlayData } from "./usePlayData";
import { usePlayVariant } from "./variant";

/** Stadium pages draw their own glass top bar; today's screens keep the native header. */
function useNativeHeader(show: boolean) {
  const nav = useNavigation<any>();
  React.useLayoutEffect(() => {
    nav.setOptions({ headerShown: show });
  }, [nav, show]);
}

function Waiting({ error, onRetry }: { error?: boolean; onRetry?: () => void }) {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 24 }}>
      <StadiumBackdrop />
      {error ? (
        <>
          <Text style={text.strong}>Couldn't load this page.</Text>
          {onRetry ? <GhostButton label="Try again" onPress={onRetry} /> : null}
        </>
      ) : (
        <ActivityIndicator color={colors.brand} />
      )}
    </View>
  );
}

export function PrototypePlay(props: any) {
  const { variant } = usePlayVariant("play");
  return (
    <View style={{ flex: 1 }}>
      {variant === "0" ? <PlayScreen {...props} /> : <PlayStadium variant={variant} />}
      <PlaySwitcher screen="play" />
    </View>
  );
}

function PlayStadium({ variant }: { variant: "A" | "B" }) {
  const d = usePlayData();
  return variant === "A" ? <PlayHub d={d} /> : <PlayBoard d={d} />;
}

export function PrototypeChallenge(props: any) {
  const { variant } = usePlayVariant("challenge");
  useNativeHeader(variant === "0");
  return (
    <View style={{ flex: 1 }}>
      {variant === "0" ? <ChallengeDetailScreen {...props} /> : <ChallengeStadium variant={variant} />}
      <PlaySwitcher screen="challenge" />
    </View>
  );
}

function ChallengeStadium({ variant }: { variant: "A" | "B" }) {
  const { challengeId } = useRoute<any>().params as { challengeId: string };
  const m = useChallengeModel(challengeId);
  if (!m.ready) return <Waiting error={m.challengeQuery.isError} onRetry={() => void m.challengeQuery.refetch()} />;
  return variant === "A" ? <ChallengeVersus m={m} /> : <ChallengeTicket m={m} />;
}

export function PrototypeMatch(props: any) {
  const { variant } = usePlayVariant("match");
  useNativeHeader(variant === "0");
  return (
    <View style={{ flex: 1 }}>
      {variant === "0" ? <MatchDetailScreen {...props} /> : <MatchStadium variant={variant} />}
      <PlaySwitcher screen="match" />
    </View>
  );
}

function MatchStadium({ variant }: { variant: "A" | "B" }) {
  const { matchId } = useRoute<any>().params as { matchId: string };
  const m = useMatchModel(matchId);
  if (!m.ready) return <Waiting error={m.matchQuery.isError} onRetry={() => void m.matchQuery.refetch()} />;
  return variant === "A" ? <MatchScoreboard m={m} /> : <MatchCentre m={m} />;
}

/** The score sheet follows the Match page's switcher: "0" keeps Spec 15's sheet. */
export function PrototypeScoreSheet(props: any) {
  const { variant } = usePlayVariant("match");
  return variant === "0" ? <SubmitScoreScreen {...props} /> : <ScoreSheet {...props} />;
}
