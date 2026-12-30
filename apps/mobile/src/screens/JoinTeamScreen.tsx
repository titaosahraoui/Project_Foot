import { ApiProblem } from "@/components/auth";
import { FormField, type InputRef } from "@/components/forms";
import { ScreenState } from "@/components/screen";
import { Button, Crest, DivisionBadge, Entrance, haptics, Panel } from "@/components/stadium";
import { Input } from "@/components/ui/input";
import { CITIES, formatTeamCode, type TeamLinkPreview } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import * as React from "react";
import { AccessibilityInfo, Platform, ScrollView, Text, View } from "react-native";
import { api } from "../lib/api";
import { divisionLabel } from "../lib/division-words";
import { problemFor } from "../lib/form-problems";
import { noteWaitStarted } from "../lib/player-activity";
import { queryKeys } from "../lib/query-keys";
import { useShowTeam } from "../lib/show-team";
import { checkTeamCode, teamCodeProblem } from "../lib/team-link";
import { teamTitleDetails } from "../lib/team-summary";
import { FONT } from "../theme/font-names";
import type { SharedPagesParamList } from "../navigation";

type Props = NativeStackScreenProps<SharedPagesParamList, "JoinTeam">;

function announce(text: string) {
  if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibilityWithOptions(text, { queue: true });
}

/**
 * Join a Team with its Team code: the code, typed here or brought by a Team link, then the Team it
 * belongs to. Only Join this Team joins it. Someone already in the Team goes straight to it.
 */
export function JoinTeamScreen({ navigation, route }: Props) {
  const queryClient = useQueryClient();
  const showTeam = useShowTeam(navigation);
  const linkCode = route.params?.code;
  const [typed, setTyped] = React.useState(linkCode ? formatTeamCode(linkCode) : "");
  const [attempted, setAttempted] = React.useState(false);
  // A link's code is looked up first. The form comes only when it doesn't work.
  const [showsForm, setShowsForm] = React.useState(!linkCode);
  const inputRef = React.useRef<InputRef>(null);

  // The Team tab shows only a Team it knows the Player is in, so this comes before `showTeam`.
  const refreshMyTeams = () => queryClient.invalidateQueries({ queryKey: queryKeys.myTeams });

  // Never retried by itself: every try counts towards the limit.
  const lookUp = useMutation({
    mutationFn: (code: string) => api.lookUpTeamCode(code),
    onSuccess: async (team) => {
      if (!team.isMember) return;
      await refreshMyTeams();
      showTeam(team.id);
    },
    onError: (error) => {
      const message = teamCodeProblem(error);
      announce(message);
      // Android stays silent about a problem that comes together with its form, as after a link.
      if (!showsForm && Platform.OS === "android") AccessibilityInfo.announceForAccessibility(message);
      setShowsForm(true);
    },
  });
  const join = useMutation({
    mutationFn: (code: string) => api.joinTeam(code),
    onSuccess: async (team) => {
      haptics.success();
      noteWaitStarted();
      queryClient.setQueryData(queryKeys.team(team.id), team);
      // Joining accepts a waiting invitation, and the Team's matches now ask for a Reply.
      for (const queryKey of [queryKeys.invitations, queryKeys.myMatches(), queryKeys.allMatches]) {
        void queryClient.invalidateQueries({ queryKey });
      }
      await refreshMyTeams();
      showTeam(team.id);
    },
    onError: (error) => announce(`Couldn't join the Team. ${teamCodeProblem(error)}`),
  });

  const { mutate: lookUpCode } = lookUp;
  React.useEffect(() => {
    if (linkCode) lookUpCode(linkCode);
  }, [linkCode, lookUpCode]);

  const team = lookUp.data;
  if (team && !team.isMember) {
    return (
      <Page>
        <Entrance>
          <Panel style={{ alignItems: "center", paddingVertical: 28 }}>
            <TeamPreview team={team} />
          </Panel>
        </Entrance>
        <ApiProblem title="Couldn't join the Team" message={join.isError ? teamCodeProblem(join.error) : undefined} />
        <View style={{ gap: 8 }}>
          <Button variant="lime" haptic="none" label="Join this Team" busy={join.isPending} onPress={() => join.mutate(lookUp.variables)} />
          <Button variant="plain" label="Not now" disabled={join.isPending} onPress={() => navigation.goBack()} />
        </View>
      </Page>
    );
  }
  // Someone in the Team already is on their way to its page.
  if (team || !showsForm) {
    return (
      <Page>
        <ScreenState state="loading" />
      </Page>
    );
  }

  const checked = checkTeamCode(typed);
  const typedProblem = attempted && !checked.ok ? problemFor(checked.problems, "code") : undefined;
  const problem = typedProblem ?? (lookUp.isError ? teamCodeProblem(lookUp.error) : undefined);
  const submit = () => {
    if (lookUp.isPending) return;
    setAttempted(true);
    if (checked.ok) {
      lookUp.mutate(checked.input);
      return;
    }
    inputRef.current?.focus();
    announce(checked.problems[0]!.message);
  };

  return (
    <Page>
      <Text style={{ fontFamily: FONT.sans, fontSize: 15, lineHeight: 21, color: colors.textSecondary }}>
        Ask the Captain for the Team code. You'll see the Team before you join it.
      </Text>
      <Panel>
        <FormField label="Team code" nativeID="team-code" error={problem}>
          <Input
            ref={inputRef}
            value={typed}
            onChangeText={(text) => {
              setTyped(text);
              // What the API said was about the code before this one.
              setAttempted(false);
              if (lookUp.isError) lookUp.reset();
            }}
            aria-labelledby="team-code"
            accessibilityLabel="Team code"
            aria-invalid={Boolean(problem)}
            className={problem ? "border-destructive" : undefined}
            placeholder="K7M4-QX9P"
            placeholderTextColorClassName="accent-muted-foreground"
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect={false}
            returnKeyType="go"
            onSubmitEditing={submit}
          />
        </FormField>
        <Button variant="lime" label="Find the Team" busy={lookUp.isPending} onPress={submit} />
      </Panel>
    </Page>
  );
}

function Page({ children }: { children: React.ReactNode }) {
  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 20, paddingBottom: 32, gap: 18 }}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      {children}
    </ScrollView>
  );
}

/** The Team a code belongs to: its crest, name, city, Players, Division and Captain. One item for a screen reader. */
function TeamPreview({ team }: { team: TeamLinkPreview }) {
  const place = [CITIES[team.city].name, ...teamTitleDetails(team.memberCount, false)];
  const division = team.division ? divisionLabel(team.division) : "Unranked";
  const detail = { fontFamily: FONT.sansMedium, fontSize: 15, color: colors.textSecondary } as const;
  return (
    <View
      accessible
      accessibilityLabel={[team.name, ...place, division, `Captain: ${team.captainName}`].join(", ")}
      style={{ alignItems: "center", gap: 10 }}
    >
      <Crest teamId={team.id} name={team.name} size={88} />
      <Text style={{ fontFamily: FONT.heading, fontSize: 32, textAlign: "center", textTransform: "uppercase", color: colors.textPrimary }}>
        {team.name}
      </Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", alignItems: "center", gap: 8 }}>
        <Text style={detail}>{place.join("  ·  ")}  ·</Text>
        {team.division ? <DivisionBadge level={team.division} /> : <Text style={detail}>Unranked</Text>}
      </View>
      <Text style={{ ...detail, textAlign: "center" }}>Captain: {team.captainName}</Text>
    </View>
  );
}
