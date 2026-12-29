import { ApiProblem } from "@/components/auth";
import { ScreenState } from "@/components/screen";
import { Button, Panel } from "@/components/stadium";
import { Textarea } from "@/components/ui/textarea";
import {
  AVAILABILITY_MAX_ELO_TOLERANCE,
  AVAILABILITY_MESSAGE_MAX_LENGTH,
  CITIES,
  type City,
  type MatchFormat,
  type TeamAvailability,
} from "@footconnect/shared";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as React from "react";
import { AccessibilityInfo, KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { ChoiceSelect, ChoiceToggle, FormField } from "../components/forms";
import { CaptainOnlyAlert } from "../components/matchmaking";
import { utcToAlgiersComponents } from "../lib/algiers-time";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth-context";
import { FORMAT_LABEL } from "../lib/booking-flow";
import { problemCountAnnouncement, problemFor } from "../lib/form-problems";
import {
  checkWindow,
  dayChoices,
  searchStartWords,
  timeChoices,
  windowCities,
  windowDefaults,
  type Choice,
  type WindowValues,
} from "../lib/matchmaking-forms";
import { noteWaitStarted } from "../lib/player-activity";
import { queryKeys } from "../lib/query-keys";
import { strengthRangeLabel } from "../lib/strength-words";
import { teamsCaptainedBy } from "../lib/team-summary";
import { useOpenCities } from "../lib/use-open-cities";
import { cn } from "../lib/utils";
import type { SharedPagesParamList } from "../navigation";

type Props = NativeStackScreenProps<SharedPagesParamList, "LookingForMatchEditor">;

const FORMATS: MatchFormat[] = ["FIVE_A_SIDE", "SEVEN_A_SIDE", "ELEVEN_A_SIDE"];
const DURATIONS = [60, 90, 120, 180, 240];
const RADII = [5, 10, 15, 20, 25, 50];
// Up to the widest range the API accepts: a strong Team needs it to find anyone.
const STRENGTH_RANGES = [50, 100, 150, 200, 300, AVAILABILITY_MAX_ELO_TOLERANCE];

const formatChoices: Choice[] = FORMATS.map((f) => ({ value: f, label: FORMAT_LABEL[f] }));
// Minutes alone, so five choices fit one row at 390 pt; the field says the unit.
const durationChoices: Choice[] = DURATIONS.map((m) => ({ value: String(m), label: String(m) }));
const radiusChoices: Choice[] = RADII.map((km) => ({ value: String(km), label: `${km} km` }));
const strengthChoices: Choice[] = STRENGTH_RANGES.map((n) => ({ value: String(n), label: strengthRangeLabel(n) }));

/** Adds the current value to a list of choices when the list doesn't offer it, so an edit keeps it. */
function withValue(choices: Choice[], value: string, label = value): Choice[] {
  return choices.some((c) => c.value === value) ? choices : [{ value, label }, ...choices];
}

/** Until the Captain chooses, the city is the Team's and the radius the city's own. */
type FormValues = Omit<WindowValues, "city" | "radiusKm"> & Partial<Pick<WindowValues, "city" | "radiusKm">>;

function valuesFrom(existing: TeamAvailability | undefined, teamId: string, now: Date): FormValues {
  if (!existing) {
    return {
      teamId,
      format: "FIVE_A_SIDE",
      ...windowDefaults(now),
      durationMinutes: 90,
      eloTolerance: 150,
      message: "",
    };
  }
  const start = utcToAlgiersComponents(existing.startAt);
  return {
    teamId: existing.teamId,
    format: existing.format,
    day: start.dateStr,
    time: start.timeStr,
    durationMinutes: Math.round((Date.parse(existing.endAt) - Date.parse(existing.startAt)) / 60_000),
    city: existing.city,
    radiusKm: existing.radiusKm,
    eloTolerance: existing.eloTolerance,
    message: existing.message ?? "",
  };
}

/**
 * New window, and Edit window when given one to edit: When (Team, day, time, duration), the
 * match (Format, city, radius, Strength range) and the message, each group on a raised panel, then the
 * screen's one lime button.
 */
export function LookingForMatchEditorScreen({ route, navigation }: Props) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const editId = route.params?.editAvailabilityId;
  const existing = route.params?.existingAvailability;
  const [now] = React.useState(() => new Date());

  const teamsQuery = useQuery({ queryKey: queryKeys.myTeams, queryFn: () => api.getMyTeams() });
  const captainTeams = teamsCaptainedBy(teamsQuery.data ?? [], user?.id);
  const openCities = useOpenCities(true);

  const [values, setValues] = React.useState<FormValues>(() =>
    valuesFrom(existing, route.params?.teamId ?? "", now),
  );
  const [attempted, setAttempted] = React.useState(false);
  const [apiProblem, setApiProblem] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (editId) navigation.setOptions({ title: "Edit window" });
  }, [editId, navigation]);

  // The Team defaults to the first one the viewer captains, once the Teams load.
  const teamId = values.teamId || captainTeams[0]?.id || "";
  const team = captainTeams.find((t) => t.id === teamId);
  const cities = windowCities({
    teamCity: team?.city,
    playerCities: user?.cities,
    openCities: openCities.data?.openCities,
  });
  const city = values.city ?? cities[0]!;

  const current: WindowValues = { ...values, teamId, city, radiusKm: values.radiusKm ?? CITIES[city].startingRadiusKm };
  const check =
    editId && existing ? checkWindow(current, { now: new Date() }, existing) : checkWindow(current, { now: new Date() });
  const problems = attempted && !check.ok ? check.problems : [];

  const save = useMutation({
    mutationFn: async () => {
      const ctx = { now: new Date() };
      if (editId && existing) {
        const edit = checkWindow(current, ctx, existing);
        if (!edit.ok) throw new Error(edit.problems[0]?.message);
        return api.updateAvailability(editId, edit.input);
      }
      const created = checkWindow(current, ctx);
      if (!created.ok) throw new Error(created.problems[0]?.message);
      return api.createAvailability(created.input);
    },
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.myAvailability });
      void queryClient.invalidateQueries({ queryKey: queryKeys.recommendations(saved.id) });
      if (editId) {
        navigation.goBack();
        return;
      }
      noteWaitStarted();
      navigation.replace("RecommendedOpponents", { availabilityId: saved.id, teamId: saved.teamId, availability: saved });
    },
    onError: (err) => {
      const message = err instanceof Error && err.message ? err.message : "Couldn't save the window. Try again.";
      setApiProblem(message);
      if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibilityWithOptions(message, { queue: true });
    },
  });

  const set = <K extends keyof WindowValues>(key: K, value: WindowValues[K]) =>
    setValues((v) => ({ ...v, [key]: value }));
  // Another city starts again from its own radius, and another Team from its own city.
  const chooseCity = (next: City) => {
    if (next !== city) setValues((v) => ({ ...v, city: next, radiusKm: undefined }));
  };
  const chooseTeam = (id: string) => {
    if (id !== teamId) setValues((v) => ({ ...v, teamId: id, city: undefined, radiusKm: undefined }));
  };

  const submit = () => {
    if (save.isPending) return;
    setAttempted(true);
    setApiProblem(null);
    if (!check.ok) {
      if (Platform.OS !== "web") {
        AccessibilityInfo.announceForAccessibilityWithOptions(problemCountAnnouncement(check.problems.length), {
          queue: true,
        });
      }
      return;
    }
    save.mutate();
  };

  if (teamsQuery.isPending || openCities.isPending) return <ScreenState state="loading" />;
  if (teamsQuery.isError) return <ScreenState state="error" onRetry={() => void teamsQuery.refetch()} />;
  if (captainTeams.length === 0) {
    return (
      <View style={{ flex: 1, padding: 16 }}>
        <CaptainOnlyAlert />
      </View>
    );
  }

  const days = withValue(dayChoices(now), values.day);
  const times = withValue(timeChoices(), values.time);
  const durations = withValue(durationChoices, String(values.durationMinutes));
  const cityChoices = withValue(
    cities.map((c) => ({ value: c, label: CITIES[c].name })),
    city,
    CITIES[city].name,
  );
  const savedLocation = user && user.lat !== null && user.lng !== null ? { lat: user.lat, lng: user.lng } : null;
  // An edit that keeps the city keeps where the search starts, which only the API knows.
  const cityWords = existing && existing.city === city ? undefined : searchStartWords(city, savedLocation);
  const radii = withValue(radiusChoices, String(current.radiusKm), `${current.radiusKm} km`);
  const strengths = withValue(strengthChoices, String(values.eloTolerance), strengthRangeLabel(values.eloTolerance));
  const timeError = problemFor(problems, "time");
  const messageError = problemFor(problems, "message");

  return (
    <KeyboardAvoidingView className="bg-transparent flex-1" behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: 28, gap: 18 }}>
        <ApiProblem title="Couldn't save the window" message={apiProblem ?? undefined} />

        <Panel title="When">

          {captainTeams.length > 1 && !editId ? (
            <FormField label="Team" nativeID="window-team">
              <ChoiceSelect
                nativeID="window-team"
                label="Team"
                choices={captainTeams.map((t) => ({ value: t.id, label: t.name }))}
                value={teamId}
                onChange={chooseTeam}
              />
            </FormField>
          ) : null}

          <FormField label="Day" nativeID="window-day">
            <ChoiceSelect nativeID="window-day" label="Day" choices={days} value={values.day} onChange={(d) => set("day", d)} />
          </FormField>
          <FormField
            label="Time"
            nativeID="window-time"
            description="Algiers time. A new window starts at least 6 h from now."
            error={timeError}
          >
            <ChoiceSelect
              nativeID="window-time"
              label="Time"
              choices={times}
              value={values.time}
              onChange={(t) => set("time", t)}
              invalid={Boolean(timeError)}
            />
          </FormField>
          <FormField
            label="Duration"
            nativeID="window-duration"
            description="In minutes."
            error={problemFor(problems, "durationMinutes")}
          >
            <ChoiceToggle
              nativeID="window-duration"
              label="Duration, in minutes"
              choices={durations}
              value={String(values.durationMinutes)}
              onChange={(m) => set("durationMinutes", Number(m))}
            />
          </FormField>
        </Panel>

        <Panel title="The match">
          <FormField label="Format" nativeID="window-format">
            <ChoiceToggle
              nativeID="window-format"
              label="Format"
              choices={formatChoices}
              value={values.format}
              onChange={(f) => set("format", f as MatchFormat)}
            />
          </FormField>
          <FormField label="City" nativeID="window-city" description={cityWords}>
            <ChoiceToggle
              nativeID="window-city"
              label="City"
              choices={cityChoices}
              value={city}
              onChange={(c) => chooseCity(c as City)}
            />
          </FormField>
          <FormField
            label="Radius"
            nativeID="window-radius"
            description="How far an opponent can be. You can book a Pitch anywhere in the city."
            error={problemFor(problems, "radiusKm")}
          >
            <ChoiceSelect
              nativeID="window-radius"
              label="Radius"
              choices={radii}
              value={String(current.radiusKm)}
              onChange={(km) => set("radiusKm", Number(km))}
            />
          </FormField>
          <FormField
            label="Strength range"
            nativeID="window-strength"
            description="How far an opponent's Strength can be from yours. Strength is the average Elo of a Team's best Players."
            error={problemFor(problems, "eloTolerance")}
          >
            <ChoiceSelect
              nativeID="window-strength"
              label="Strength range"
              choices={strengths}
              value={String(values.eloTolerance)}
              onChange={(n) => set("eloTolerance", Number(n))}
            />
          </FormField>
        </Panel>

        <Panel>
          <FormField label="Message" nativeID="window-message" optional error={messageError}>
            <Textarea
              aria-labelledby="window-message"
              accessibilityLabel={Platform.OS === "ios" ? "Message, optional" : undefined}
              aria-invalid={messageError ? true : undefined}
              className={cn(messageError && "border-destructive")}
              placeholder="A note for the Teams that see your window"
              placeholderTextColorClassName="accent-muted-foreground"
              maxLength={AVAILABILITY_MESSAGE_MAX_LENGTH + 20}
              value={values.message}
              onChangeText={(m) => set("message", m)}
            />
          </FormField>

        </Panel>

        <Button variant="lime" label={editId ? "Save changes" : "Publish window"} busy={save.isPending} onPress={submit} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
