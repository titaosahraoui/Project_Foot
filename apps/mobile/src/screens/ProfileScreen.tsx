import { FormField, type InputRef } from "@/components/forms";
import { ConfirmDialog, LargeTitle, ListRow, ScreenState } from "@/components/screen";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Text } from "@/components/ui/text";
import { Textarea } from "@/components/ui/textarea";
import type { AuthUser, PlayerPosition, SkillLevel } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import { useNavigation } from "@react-navigation/native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleAlert, MapPin } from "lucide-react-native";
import * as React from "react";
import { AccessibilityInfo, Platform, RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { SectionTitle } from "../components/home";
import { ProfileChoiceField, ProfileLocationFields, ProfileSkeleton } from "../components/profile";
import { PlayerAvatar } from "../components/team";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth-context";
import { problemCountAnnouncement, problemFor } from "../lib/form-problems";
import { checkProfile } from "../lib/profile-form";
import { describeLocation } from "../lib/profile-location";
import { queryKeys } from "../lib/query-keys";
import { summarizeTeamForList } from "../lib/team-summary";
import type { TabParamList } from "../navigation";

const POSITION_LABEL: Record<PlayerPosition, string> = {
  GK: "Goalkeeper",
  DEF: "Defender",
  MID: "Midfielder",
  FWD: "Forward",
  FLEX: "Any position",
};

const SKILL_LABEL: Record<SkillLevel, string> = {
  BEGINNER: "Beginner",
  INTERMEDIATE: "Intermediate",
  ADVANCED: "Advanced",
  PRO: "Pro",
};

const POSITION_CHOICES = [
  { label: "Not set", value: null },
  ...(Object.keys(POSITION_LABEL) as PlayerPosition[]).map((value) => ({ label: POSITION_LABEL[value], value })),
];
const SKILL_CHOICES = [
  { label: "Not set", value: null },
  ...(Object.keys(SKILL_LABEL) as SkillLevel[]).map((value) => ({ label: SKILL_LABEL[value], value })),
];

/** One line of the player card: its label, then its value or "Not set". */
function Fact({ label, value }: { label: string; value: string | null }) {
  return (
    <View accessible accessibilityLabel={`${label}, ${value ?? "Not set"}`} className="gap-0.5">
      <Text className="text-muted-foreground text-sm">{label}</Text>
      <Text className={value ? "text-foreground text-base" : "text-muted-foreground text-base"}>{value ?? "Not set"}</Text>
    </View>
  );
}

function ProfileForm({ profile, onDone, onSaved }: { profile: AuthUser; onDone: () => void; onSaved: () => void }) {
  const { setUser } = useAuth();
  const queryClient = useQueryClient();
  const [displayName, setDisplayName] = React.useState(profile.displayName);
  const [position, setPosition] = React.useState<PlayerPosition | null>(profile.position);
  const [skillLevel, setSkillLevel] = React.useState<SkillLevel | null>(profile.skillLevel);
  const [bio, setBio] = React.useState(profile.bio ?? "");
  const [avatarUrl, setAvatarUrl] = React.useState(profile.avatarUrl ?? "");
  const [latitude, setLatitude] = React.useState(profile.lat?.toString() ?? "");
  const [longitude, setLongitude] = React.useState(profile.lng?.toString() ?? "");
  const [attempted, setAttempted] = React.useState(false);
  const refs = {
    displayName: React.useRef<InputRef>(null),
    bio: React.useRef<InputRef>(null),
    avatarUrl: React.useRef<InputRef>(null),
    latitude: React.useRef<InputRef>(null),
    longitude: React.useRef<InputRef>(null),
  };

  const save = useMutation({
    mutationFn: (input: Parameters<typeof api.updateMyProfile>[0]) => api.updateMyProfile(input),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.me(updated.id), updated);
      setUser(updated);
      onSaved();
    },
  });

  // Problems appear after the first submit, then update as the Player types.
  const checked = checkProfile({ displayName, bio, position, skillLevel, avatarUrl, latitude, longitude });
  const problems = attempted && !checked.ok ? checked.problems : [];

  const submit = () => {
    setAttempted(true);
    if (!checked.ok) {
      refs[checked.problems[0]!.field as keyof typeof refs]?.current?.focus();
      if (Platform.OS !== "web") {
        AccessibilityInfo.announceForAccessibilityWithOptions(problemCountAnnouncement(checked.problems.length), {
          queue: true,
        });
      }
      return;
    }
    save.mutate(checked.input);
  };
  const error = (field: string) => problemFor(problems, field);

  return (
    <View className="gap-5">
      <SectionTitle>Edit profile</SectionTitle>
      <View accessibilityLiveRegion="polite" collapsable={false}>
        {save.isError ? (
          <Alert variant="destructive" icon={CircleAlert}>
            <AlertTitle>Couldn't save your profile</AlertTitle>
            <AlertDescription>Your changes are still here. Try again.</AlertDescription>
          </Alert>
        ) : null}
      </View>
      <FormField label="Name" nativeID="profile-name" error={error("displayName")}>
        <Input
          ref={refs.displayName}
          value={displayName}
          onChangeText={setDisplayName}
          aria-labelledby="profile-name"
          accessibilityLabel="Name"
          aria-invalid={Boolean(error("displayName"))}
          className={error("displayName") ? "border-destructive" : undefined}
          autoComplete="name"
        />
      </FormField>
      <ProfileChoiceField
        label="Position"
        nativeID="profile-position"
        value={position}
        choices={POSITION_CHOICES}
        onChange={setPosition}
      />
      <ProfileChoiceField
        label="Skill level"
        nativeID="profile-skill"
        value={skillLevel}
        choices={SKILL_CHOICES}
        onChange={setSkillLevel}
      />
      <FormField label="About you" nativeID="profile-bio" optional description="Up to 500 characters." error={error("bio")}>
        <Textarea
          ref={refs.bio}
          value={bio}
          onChangeText={setBio}
          aria-labelledby="profile-bio"
          accessibilityLabel="About you"
          aria-invalid={Boolean(error("bio"))}
          className={error("bio") ? "border-destructive" : undefined}
        />
      </FormField>
      <FormField label="Picture link" nativeID="profile-avatar" optional description="A link that starts with https://." error={error("avatarUrl")}>
        <Input
          ref={refs.avatarUrl}
          value={avatarUrl}
          onChangeText={setAvatarUrl}
          aria-labelledby="profile-avatar"
          accessibilityLabel="Picture link"
          aria-invalid={Boolean(error("avatarUrl"))}
          className={error("avatarUrl") ? "border-destructive" : undefined}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
        />
      </FormField>
      <View className="gap-2">
        <Text className="text-text-secondary text-sm">Your area. Opponents are matched by distance.</Text>
        <ProfileLocationFields
          latitude={latitude}
          longitude={longitude}
          latitudeError={error("latitude")}
          longitudeError={error("longitude")}
          latitudeRef={refs.latitude}
          longitudeRef={refs.longitude}
          onLatitudeChange={setLatitude}
          onLongitudeChange={setLongitude}
        />
      </View>
      <View className="gap-2 pt-2">
        <Button className="h-auto min-h-12 w-full" disabled={save.isPending} onPress={submit}>
          <Text>{save.isPending ? "Saving…" : "Save"}</Text>
        </Button>
        <Button variant="ghost" className="h-auto min-h-12 w-full" disabled={save.isPending} onPress={onDone}>
          <Text>Cancel</Text>
        </Button>
      </View>
    </View>
  );
}

function ProfileView({ profile, saved, onEdit }: { profile: AuthUser; saved: boolean; onEdit: () => void }) {
  const { user, logout } = useAuth();
  const navigation = useNavigation<BottomTabNavigationProp<TabParamList>>();
  const [askSignOut, setAskSignOut] = React.useState(false);
  const teams = useQuery({ queryKey: queryKeys.myTeams, queryFn: () => api.getMyTeams() });
  const area = describeLocation(profile.lat, profile.lng);

  return (
    <View className="gap-6">
      <View className="flex-row items-center gap-4">
        <PlayerAvatar name={profile.displayName} uri={profile.avatarUrl} className="size-16" />
        <View className="flex-1 gap-0.5">
          <Text className="font-sans-semibold text-foreground text-xl">{profile.displayName}</Text>
          <Text className="text-text-secondary text-sm">{profile.email}</Text>
        </View>
      </View>

      <View accessibilityLiveRegion="polite" collapsable={false}>
        {saved ? <Text className="text-success text-sm">Profile saved.</Text> : null}
      </View>

      {area === null ? (
        <Alert icon={MapPin}>
          <AlertTitle>Add your area. Opponents are matched by distance.</AlertTitle>
          <AlertDescription>
            <Button variant="link" className="h-auto min-h-11 px-0" onPress={onEdit}>
              <Text>Add your area</Text>
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      <Card className="py-4">
        <CardContent className="gap-4 px-4">
          <Fact label="Position" value={profile.position ? POSITION_LABEL[profile.position] : null} />
          <Fact label="Skill level" value={profile.skillLevel ? SKILL_LABEL[profile.skillLevel] : null} />
          <Fact label="Area" value={area} />
          <Fact label="About you" value={profile.bio?.trim() || null} />
          <Button variant="outline" className="h-auto min-h-11 w-full" onPress={onEdit}>
            <Text>Edit profile</Text>
          </Button>
        </CardContent>
      </Card>

      <View className="gap-2">
        <SectionTitle>Your Teams</SectionTitle>
        {teams.isPending ? (
          <ScreenState state="loading" />
        ) : teams.isError ? (
          <ScreenState state="error" onRetry={() => void teams.refetch()} />
        ) : teams.data.length === 0 ? (
          <Text className="text-text-secondary text-base">
            You're not in a Team yet. Create one or answer an invitation in Teams.
          </Text>
        ) : (
          teams.data.map((t, i) => {
            const s = summarizeTeamForList(t, user?.id);
            return (
              <View key={t.id}>
                {i > 0 ? <Separator /> : null}
                <ListRow
                  title={t.name}
                  leading={<PlayerAvatar name={t.name} uri={t.logoUrl} />}
                  meta={[s.positionLabel, s.rating.isRated ? `${s.rating.label} Elo` : "Unranked"]}
                  onPress={() => navigation.navigate("Teams", { screen: "TeamDetail", params: { teamId: t.id } })}
                />
              </View>
            );
          })
        )}
      </View>

      <Button variant="outline" className="h-auto min-h-11 w-full" onPress={() => setAskSignOut(true)}>
        <Text>Sign out</Text>
      </Button>
      <ConfirmDialog
        open={askSignOut}
        onOpenChange={setAskSignOut}
        title="Sign out?"
        description="You'll need your email and password to sign in again."
        confirmLabel="Sign out"
        cancelLabel="Stay signed in"
        onConfirm={() => void logout()}
      />
    </View>
  );
}

/** Profile: who you are, your player card, your Teams, and Sign out. */
export function ProfileScreen() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [editing, setEditing] = React.useState(false);
  const [saved, setSaved] = React.useState(false);
  const [refreshing, setRefreshing] = React.useState(false);
  const me = useQuery({
    queryKey: queryKeys.me(user?.id ?? ""),
    queryFn: () => api.getMyProfile(),
    initialData: user ?? undefined,
    enabled: Boolean(user),
  });

  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([me.refetch(), queryClient.invalidateQueries({ queryKey: queryKeys.myTeams })]);
    } finally {
      setRefreshing(false);
    }
  };

  const body = (() => {
    if (me.isError && !me.data) return <ScreenState state="error" onRetry={() => void me.refetch()} />;
    if (!me.data) return <ScreenState state="loading" skeleton={<ProfileSkeleton />} />;
    return editing ? (
      <ProfileForm
        key={me.data.id}
        profile={me.data}
        onDone={() => setEditing(false)}
        onSaved={() => {
          setSaved(true);
          setEditing(false);
        }}
      />
    ) : (
      <ProfileView
        profile={me.data}
        saved={saved}
        onEdit={() => {
          setSaved(false);
          setEditing(true);
        }}
      />
    );
  })();

  return (
    // SafeAreaView ignores className on native, so it takes style; the ScrollView carries the theme.
    <SafeAreaView edges={["top"]} style={{ flex: 1 }}>
      <ScrollView
        className="bg-background flex-1"
        contentContainerClassName="gap-6 px-4 pb-10 pt-4"
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.brand} colors={[colors.brand]} />
        }
      >
        <LargeTitle title="Profile" />
        {body}
      </ScrollView>
    </SafeAreaView>
  );
}
