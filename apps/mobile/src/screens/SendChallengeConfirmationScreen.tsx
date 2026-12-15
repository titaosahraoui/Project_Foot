import { TeamPair } from "@/components/screen";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { Textarea } from "@/components/ui/textarea";
import { AVAILABILITY_MESSAGE_MAX_LENGTH } from "@footconnect/shared";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleAlert } from "lucide-react-native";
import * as React from "react";
import { AccessibilityInfo, KeyboardAvoidingView, Linking, Platform, ScrollView, View } from "react-native";
import { FormField } from "../components/forms";
import { api } from "../lib/api";
import { FORMAT_LABEL } from "../lib/booking-flow";
import { problemFor } from "../lib/form-problems";
import { useIdempotencyKey } from "../lib/idempotency";
import { checkChallengeMessage } from "../lib/matchmaking-forms";
import { mapsUrl, radiusWords } from "../lib/place-words";
import { queryKeys } from "../lib/query-keys";
import { getRatingDisplay } from "../lib/rating-display";
import { formatWhenRange } from "../lib/time-words";
import { cn } from "../lib/utils";
import type { PlayStackParamList } from "../navigation";

type Props = NativeStackScreenProps<PlayStackParamList, "SendChallengeConfirmation">;

function mapsPlatform(): "ios" | "android" | "web" {
  return Platform.OS === "ios" || Platform.OS === "android" ? Platform.OS : "web";
}

/** Send challenge: who, when, where, an optional message, and the one lime button. */
export function SendChallengeConfirmationScreen({ route, navigation }: Props) {
  const { challengerAvailability: window, recommendation } = route.params;
  const queryClient = useQueryClient();
  const { idempotencyKey } = useIdempotencyKey();
  const [message, setMessage] = React.useState("");
  const [attempted, setAttempted] = React.useState(false);
  const now = new Date();

  const teamQuery = useQuery({ queryKey: queryKeys.team(window.teamId), queryFn: () => api.getTeam(window.teamId) });
  const myRating = getRatingDisplay(teamQuery.data?.competitive);
  const check = checkChallengeMessage(message);
  const messageError = attempted && !check.ok ? problemFor(check.problems, "message") : undefined;
  const area = window.approximateArea;

  const send = useMutation({
    mutationFn: (input: { message?: string }) =>
      api.createChallenge(
        {
          challengerAvailabilityId: window.id,
          opponentAvailabilityId: recommendation.availabilityId,
          challengerTeamId: window.teamId,
          opponentTeamId: recommendation.team.id,
          ...input,
        },
        idempotencyKey,
      ),
    onSuccess: (challenge) => {
      void queryClient.invalidateQueries({ queryKey: ["recommendations"] });
      void queryClient.invalidateQueries({ queryKey: queryKeys.myAvailability });
      void queryClient.invalidateQueries({ queryKey: ["challengeOutbox"] });
      void queryClient.invalidateQueries({ queryKey: queryKeys.actionQueue });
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
    <KeyboardAvoidingView className="bg-background flex-1" behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerClassName="gap-5 px-4 pb-10 pt-4">
        {send.isError ? (
          <View accessibilityLiveRegion="polite">
            <Alert variant="destructive" icon={CircleAlert}>
              <AlertTitle>Couldn't send the challenge</AlertTitle>
              <AlertDescription>
                {send.error instanceof Error && send.error.message
                  ? send.error.message
                  : "Check your connection and try again."}
              </AlertDescription>
            </Alert>
          </View>
        ) : null}

        <TeamPair
          home={{
            name: teamQuery.data?.name ?? "Your Team",
            detail: myRating.isRated ? `${myRating.label} Elo` : myRating.label,
          }}
          away={{ name: recommendation.team.name, detail: `${Math.round(recommendation.team.elo)} Elo` }}
        />

        <View className="gap-1">
          <Text className="font-sans-semibold text-foreground text-base tabular-nums">
            {formatWhenRange(recommendation.overlappingWindow.startAt, recommendation.overlappingWindow.endAt, now)}
          </Text>
          <Text className="text-muted-foreground text-sm">{FORMAT_LABEL[recommendation.format]}</Text>
        </View>

        <View className="flex-row items-center justify-between gap-3">
          <Text className="text-foreground text-base">{radiusWords(window.radiusKm)}</Text>
          <Button
            variant="link"
            className="h-auto min-h-11 px-0"
            onPress={() => void Linking.openURL(mapsUrl({ label: "Agreed area", lat: area.lat, lng: area.lng }, mapsPlatform()))}
          >
            <Text>Open in Maps</Text>
          </Button>
        </View>

        <FormField label="Message" nativeID="challenge-message" optional error={messageError}>
          <Textarea
            aria-labelledby="challenge-message"
            accessibilityLabel={Platform.OS === "ios" ? "Message, optional" : undefined}
            aria-invalid={messageError ? true : undefined}
            className={cn(messageError && "border-destructive")}
            placeholder={`A note for ${recommendation.team.name}`}
            placeholderTextColorClassName="accent-muted-foreground"
            maxLength={AVAILABILITY_MESSAGE_MAX_LENGTH + 20}
            value={message}
            onChangeText={setMessage}
          />
        </FormField>

        <Button className="h-auto min-h-12 w-full" disabled={send.isPending} onPress={submit}>
          <Text>Send challenge</Text>
        </Button>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
