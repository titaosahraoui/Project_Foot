import { ConfirmDialog, PrivacyPolicyLink, ScreenState } from "@/components/screen";
import { Button, Entrance, Eyebrow, Panel, StatusChip } from "@/components/stadium";
import { colors } from "@footconnect/ui";
import { useFocusEffect } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleCheck, KeyRound, LogOut, PenLine } from "lucide-react-native";
import * as React from "react";
import { AccessibilityInfo, Platform, RefreshControl, ScrollView, Text, View } from "react-native";
import { CitiesCallout, NotificationsButton, PlayerCard, PlayerCodePanel, ProfileSkeleton, TeamCrestRow } from "../components/profile";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth-context";
import { profileElo, profileNumbers } from "../lib/profile-card";
import { queryKeys } from "../lib/query-keys";
import { summarizeTeamForList } from "../lib/team-summary";
import { describeWhereYouPlay } from "../lib/where-you-play";
import type { ProfileStackParamList } from "../navigation";
import { FONT } from "../theme/font-names";

type Props = NativeStackScreenProps<ProfileStackParamList, "ProfileMain">;

/**
 * Profile, the Player card: you as a portrait card with your numbers, Edit profile (a sheet in
 * Profile's stack), your Player code, your Teams as crest rows, Sign-in methods, Notifications, Sign out,
 * which asks first, Delete account, which opens its own page, and the privacy policy. While you have chosen no cities, the cities callout takes the lime button and Edit profile is an outline button.
 */
export function ProfileScreen({ navigation, route }: Props) {
  const { user, logout } = useAuth();
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = React.useState(false);
  const [askSignOut, setAskSignOut] = React.useState(false);
  const savedAt = route.params?.savedAt;

  const me = useQuery({
    queryKey: queryKeys.me(user?.id ?? ""),
    queryFn: () => api.getMyProfile(),
    initialData: user ?? undefined,
    enabled: Boolean(user),
  });
  const teams = useQuery({ queryKey: queryKeys.myTeams, queryFn: () => api.getMyTeams() });
  const rating = useQuery({
    queryKey: queryKeys.playerRating(user?.id ?? ""),
    queryFn: () => api.getPlayerRating(user!.id),
    enabled: Boolean(user),
  });
  // The tab stays mounted, and a match verified meanwhile moves your Elo, so coming back asks again.
  useFocusEffect(
    React.useCallback(() => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.playerRating(user?.id ?? "") });
    }, [queryClient, user?.id]),
  );

  React.useEffect(() => {
    if (savedAt && Platform.OS === "ios") AccessibilityInfo.announceForAccessibilityWithOptions("Profile saved", { queue: true });
  }, [savedAt]);

  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([me.refetch(), rating.refetch(), queryClient.invalidateQueries({ queryKey: queryKeys.myTeams })]);
    } finally {
      setRefreshing(false);
    }
  };

  const edit = (focusCities = false) => {
    navigation.setParams({ savedAt: undefined });
    navigation.navigate("ProfileEdit", focusCities ? { focusCities } : undefined);
  };

  const body = (() => {
    if (me.isError && !me.data) return <ScreenState state="error" onRetry={() => void me.refetch()} />;
    if (!me.data) return <ScreenState state="loading" skeleton={<ProfileSkeleton />} />;
    const profile = me.data;
    const place = describeWhereYouPlay(profile);
    return (
      <>
        <Entrance>
          <PlayerCard
            profile={profile}
            place={place}
            numbers={teams.data ? profileNumbers(teams.data, user?.id) : null}
            elo={profileElo(rating.data, rating.isError)}
            onOpenLadder={(standing) => navigation.navigate("DivisionLadder", { standing })}
          />
        </Entrance>

        {/* The live region stays mounted; while empty it gives back the gap above it. */}
        <View accessibilityLiveRegion="polite" collapsable={false} style={savedAt ? undefined : { marginTop: -18 }}>
          {savedAt ? <StatusChip word="Profile saved" icon={CircleCheck} tone="good" /> : null}
        </View>

        {place.unanswered ? <CitiesCallout onChoose={() => edit(true)} /> : null}
        <Button variant={place.unanswered ? "outline" : "lime"} label="Edit profile" icon={PenLine} onPress={() => edit()} />

        {/* An older API, or a profile saved before codes, has none. */}
        {profile.playerCode ? <PlayerCodePanel playerCode={profile.playerCode} /> : null}

        <Panel title="Your Teams">
          {teams.isPending ? (
            <ScreenState state="loading" />
          ) : teams.isError ? (
            <ScreenState state="error" onRetry={() => void teams.refetch()} />
          ) : teams.data.length === 0 ? (
            <Text style={{ fontFamily: FONT.sans, fontSize: 15, color: colors.textSecondary }}>
              You're not in a Team yet. Create one or answer an invitation in the Team tab.
            </Text>
          ) : (
            <View>
              {teams.data.map((t) => {
                const s = summarizeTeamForList(t, user?.id);
                return (
                  <TeamCrestRow
                    key={t.id}
                    team={t}
                    role={s.positionLabel}
                    rated={s.rating.isRated}
                    onPress={() => navigation.navigate("TeamDetail", { teamId: t.id })}
                  />
                );
              })}
            </View>
          )}
        </Panel>

        <View style={{ gap: 8 }}>
          <Eyebrow>Account</Eyebrow>
          <Button
            variant="outline"
            label="Sign-in methods"
            icon={KeyRound}
            onPress={() => navigation.navigate("SignInMethods")}
          />
          <NotificationsButton onPress={() => navigation.navigate("NotificationSettings")} />
          <Button variant="outline" label="Sign out" icon={LogOut} onPress={() => setAskSignOut(true)} />
          <Button variant="plain" label="Delete account" onPress={() => navigation.navigate("DeleteAccount")} />
          <PrivacyPolicyLink />
        </View>
        <ConfirmDialog
          open={askSignOut}
          onOpenChange={setAskSignOut}
          title="Sign out?"
          description="You'll have to sign in again to use the app."
          confirmLabel="Sign out"
          cancelLabel="Stay signed in"
          onConfirm={() => void logout()}
        />
      </>
    );
  })();

  return (
    // The glass top bar carries the title and handles the top inset.
    <View className="bg-transparent" style={{ flex: 1 }}>
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ gap: 18, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 32 }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.brand} colors={[colors.brand]} />
        }
      >
        {body}
      </ScrollView>
    </View>
  );
}
