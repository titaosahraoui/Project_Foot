import { ApiProblem } from "@/components/auth";
import { ScreenState } from "@/components/screen";
import { Button, haptics, Panel, PressBounce } from "@/components/stadium";
import { Icon } from "@/components/ui/icon";
import { ApiError } from "@footconnect/api-client";
import { BOOKING_MESSAGE_MAX_LENGTH, matchFormatSchema, type MatchFormat, type TournamentPlaces } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react-native";
import * as React from "react";
import { AccessibilityInfo, KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { ChoiceSelect, ChoiceToggle, FormField } from "../components/forms";
import { EveningsField, showProposal, TextField, useHosting } from "../components/tournament";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth-context";
import { FORMAT_LABEL } from "../lib/booking-flow";
import { problemCountAnnouncement, problemFor } from "../lib/form-problems";
import { useCommandKeys } from "../lib/idempotency";
import type { Choice } from "../lib/matchmaking-forms";
import { noteWaitStarted } from "../lib/player-activity";
import { queryKeys } from "../lib/query-keys";
import {
  checkProposal,
  eveningsNote,
  firstDayChoices,
  HOSTING_REFUSAL,
  hostingCities,
  lastDayChoices,
  proposalDefaults,
  withFirstDay,
  type ProposalValues,
} from "../lib/tournament-hosting";
import { FONT } from "../theme/font-names";
import type { SharedPagesParamList } from "../navigation";

type Props = NativeStackScreenProps<SharedPagesParamList, "HostTournament">;

const formatChoices: Choice[] = matchFormatSchema.options.map((f) => ({ value: f, label: FORMAT_LABEL[f] }));
const placesChoices: Choice[] = [8, 16].map((n) => ({ value: String(n), label: String(n) }));

function announce(message: string) {
  if (Platform.OS !== "web") AccessibilityInfo.announceForAccessibilityWithOptions(message, { queue: true });
}

/**
 * Host a tournament: what a Captain asks a Pitch Owner for. Only a name and a Pitch are missing when
 * it opens. The Entry Fee and the prize come later, once the Host knows the Price.
 */
export function HostTournamentScreen({ route, navigation }: Props) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { keyFor, settle } = useCommandKeys();
  const [now] = React.useState(() => new Date());
  const [values, setValues] = React.useState<Omit<ProposalValues, "pitchId">>(() => ({ teamId: "", ...proposalDefaults(now) }));
  const [attempted, setAttempted] = React.useState(false);

  const hostingQuery = useHosting();
  const teamsQuery = useQuery({ queryKey: queryKeys.myTeams, queryFn: () => api.getMyTeams() });
  const teams = hostingQuery.data?.teams ?? [];
  const teamId = values.teamId || teams[0]?.id || "";
  // A Pitch belongs to the Format it was chosen for, because it needs a Game Option in it.
  const chosen = route.params?.pick;
  const pitch = chosen?.format === values.format ? chosen : undefined;

  const current: ProposalValues = { ...values, teamId, pitchId: pitch?.id ?? "" };
  const check = checkProposal(current, new Date());
  const problems = attempted && !check.ok ? check.problems : [];
  const set = (changed: Partial<ProposalValues>) => setValues((v) => ({ ...v, ...changed }));

  const send = useMutation({
    mutationFn: async () => {
      if (!check.ok) throw new Error(check.problems[0]?.message);
      return api.proposeTournament(check.input, keyFor(check.input));
    },
    onSuccess: (proposal) => {
      settle();
      haptics.success();
      announce("Sent to the Pitch Owner");
      noteWaitStarted();
      showProposal(queryClient, proposal);
      navigation.replace("TournamentProposal", { proposalId: proposal.id });
    },
    onError: (err) => {
      if (Platform.OS === "ios") announce(err.message);
      // A tournament started on another phone, or a Team that changed: the page says which.
      if (err instanceof ApiError) void hostingQuery.refetch();
    },
  });

  const submit = () => {
    setAttempted(true);
    send.reset();
    if (check.ok) send.mutate();
    else announce(problemCountAnnouncement(check.problems.length));
  };

  if (hostingQuery.isPending || teamsQuery.isPending) return <ScreenState state="loading" />;
  if (!hostingQuery.data || !teamsQuery.data) {
    return <ScreenState state="error" onRetry={() => void Promise.all([hostingQuery.refetch(), teamsQuery.refetch()])} />;
  }
  const { refusal } = hostingQuery.data;
  if (refusal && !send.isSuccess) {
    return (
      <View style={{ flex: 1, padding: 16 }}>
        <ScreenState state="empty" title="You can't host a tournament now" message={HOSTING_REFUSAL[refusal]} />
      </View>
    );
  }

  const team = teamsQuery.data.find(({ id }) => id === teamId);
  const pitchError = problemFor(problems, "pitchId");
  const openPitches = () =>
    navigation.navigate("HostPitch", {
      format: values.format,
      cities: hostingCities(team?.city ?? "ALGIERS", user?.cities),
      chosenId: pitch?.id,
      sourceKey: route.key,
    });

  return (
    <KeyboardAvoidingView className="bg-transparent flex-1" behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: 28, gap: 18 }}>
        <Text style={{ fontFamily: FONT.sans, fontSize: 15, lineHeight: 21, color: colors.textSecondary }}>
          Ask a Pitch Owner for the Pitch and the times. You bring the Teams, collect the Entry Fee and give the prize.
        </Text>

        <Panel title="The tournament">
          {teams.length > 1 ? (
            <FormField label="Your Team" nativeID="host-team" description="The Pitch Owner sees it with your name.">
              <ChoiceSelect
                nativeID="host-team"
                label="Your Team"
                choices={teams.map((t) => ({ value: t.id, label: t.name }))}
                value={teamId}
                onChange={(id) => set({ teamId: id })}
              />
            </FormField>
          ) : null}
          <TextField
            label="Name"
            nativeID="host-name"
            placeholder="Kouba Winter Cup"
            maxLength={80}
            error={problemFor(problems, "name")}
            value={values.name}
            onChangeText={(name) => set({ name })}
          />
          <FormField label="Format" nativeID="host-format">
            <ChoiceToggle nativeID="host-format" label="Format" choices={formatChoices} value={values.format} onChange={(f) => set({ format: f as MatchFormat })} />
          </FormField>
          <FormField label="Teams" nativeID="host-places" description="Groups of 4, then a knockout.">
            <ChoiceToggle
              nativeID="host-places"
              label="Teams"
              choices={placesChoices}
              value={String(values.places)}
              onChange={(n) => set({ places: Number(n) as TournamentPlaces })}
            />
          </FormField>
          <FormField label="Pitch" nativeID="host-pitch" error={pitchError}>
            <PressBounce
              role="button"
              accessibilityLabel={`Pitch, ${pitch?.name ?? "not chosen"}`}
              accessibilityHint="Opens the Pitches you can ask for"
              onPress={openPitches}
              scaleTo={0.98}
              style={{
                minHeight: 48,
                flexDirection: "row",
                alignItems: "center",
                gap: 10,
                paddingHorizontal: 12,
                paddingVertical: 10,
                borderRadius: 10,
                borderWidth: 1,
                borderColor: pitchError ? colors.loss : colors.borderDefault,
              }}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontFamily: FONT.sansMedium, fontSize: 16, color: pitch ? colors.textPrimary : colors.textSecondary }}>
                  {pitch?.name ?? "Choose a Pitch"}
                </Text>
                {pitch ? <Text style={{ fontFamily: FONT.sans, fontSize: 13, color: colors.textSecondary }}>{pitch.address}</Text> : null}
              </View>
              <Icon as={ChevronRight} aria-hidden color={colors.textMuted} size={16} />
            </PressBounce>
          </FormField>
        </Panel>

        <Panel title="When">
          <FormField label="First day" nativeID="host-first-day" error={problemFor(problems, "firstDay")}>
            <ChoiceSelect
              nativeID="host-first-day"
              label="First day"
              choices={firstDayChoices(now)}
              value={values.firstDay}
              onChange={(day) => set(withFirstDay(values, day))}
            />
          </FormField>
          <FormField label="Last day" nativeID="host-last-day" error={problemFor(problems, "lastDay")}>
            <ChoiceSelect
              nativeID="host-last-day"
              label="Last day"
              choices={lastDayChoices(values.firstDay)}
              value={values.lastDay}
              onChange={(lastDay) => set({ lastDay })}
            />
          </FormField>
          <EveningsField
            chosen={values.weekdays}
            onChange={(weekdays) => set({ weekdays })}
            description={eveningsNote(values)}
            error={problemFor(problems, "weekdays")}
          />
        </Panel>

        <Panel>
          <TextField
            label="Message"
            nativeID="host-message"
            multiline
            optional
            placeholder="The hours that suit you, or anything else to know"
            maxLength={BOOKING_MESSAGE_MAX_LENGTH + 20}
            error={problemFor(problems, "message")}
            value={values.message}
            onChangeText={(message) => set({ message })}
          />
        </Panel>

        <Text style={{ fontFamily: FONT.sans, fontSize: 14, lineHeight: 20, color: colors.textSecondary }}>
          The Pitch Owner has 3 days to offer a time for every match and one Price, or to decline. No Team can enter before you take the offer.
        </Text>
        <ApiProblem
          title={send.isError ? "Couldn't send the proposal" : undefined}
          message={send.isError ? send.error.message || "Check your connection and try again." : problems.length > 0 ? problemCountAnnouncement(problems.length) : undefined}
        />
        <Button variant="lime" label="Send to the Pitch Owner" haptic="none" busy={send.isPending} disabled={send.isSuccess} onPress={submit} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
