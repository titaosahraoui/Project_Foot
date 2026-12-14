import { useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useNavigation } from "@react-navigation/native";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import { SafeAreaView } from "react-native-safe-area-context";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  updateProfileSchema,
  type AuthUser,
  type PlayerPosition,
  type SkillLevel,
  type UpdateProfileInput,
} from "@footconnect/shared";
import { colors, radii, spacing } from "@footconnect/ui";
import { ProfileChoiceField } from "../components/profile/ProfileChoiceField";
import { ProfileSkeleton } from "../components/profile/ProfileSkeleton";
import { ProfileLocationFields } from "../components/profile/ProfileLocationFields";
import { Avatar, Badge, Button, Card, Input, Text } from "../components/legacy";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth-context";
import { describeLocation } from "../lib/profile-location";
import type { TabParamList } from "../navigation";
import { getProfileCompleteness } from "../lib/profile-completeness";
import { summarizeTeamForList } from "../lib/team-summary";

const POSITION_CHOICES = [
  { label: "Not set", value: null },
  { label: "GK", value: "GK" },
  { label: "DEF", value: "DEF" },
  { label: "MID", value: "MID" },
  { label: "FWD", value: "FWD" },
  { label: "FLEX", value: "FLEX" },
] as const satisfies ReadonlyArray<{ label: string; value: PlayerPosition | null }>;

const SKILL_CHOICES = [
  { label: "Not set", value: null },
  { label: "Beginner", value: "BEGINNER" },
  { label: "Intermediate", value: "INTERMEDIATE" },
  { label: "Advanced", value: "ADVANCED" },
  { label: "Pro", value: "PRO" },
] as const satisfies ReadonlyArray<{ label: string; value: SkillLevel | null }>;

const SKILL_LABEL: Record<SkillLevel, string> = {
  BEGINNER: "Beginner",
  INTERMEDIATE: "Intermediate",
  ADVANCED: "Advanced",
  PRO: "Pro",
};

const POSITION_LABEL: Record<PlayerPosition, string> = {
  GK: "Goalkeeper",
  DEF: "Defender",
  MID: "Midfielder",
  FWD: "Forward",
  FLEX: "Flexible",
};

type ProfileField = keyof UpdateProfileInput;
type FieldErrors = Partial<Record<ProfileField, string>>;

function numberField(value: string): number | undefined {
  return value.trim() === "" ? undefined : Number(value);
}

function validateProfile(input: {
  displayName: string;
  position: PlayerPosition | null;
  skillLevel: SkillLevel | null;
  bio: string;
  avatarUrl: string;
  latitude: string;
  longitude: string;
}): { data?: UpdateProfileInput; errors: FieldErrors } {
  const latitude = numberField(input.latitude);
  const longitude = numberField(input.longitude);
  const coordinates =
    latitude === undefined && longitude === undefined
      ? { lat: null, lng: null }
      : {
          ...(latitude === undefined ? {} : { lat: latitude }),
          ...(longitude === undefined ? {} : { lng: longitude }),
        };
  const result = updateProfileSchema.safeParse({
    displayName: input.displayName,
    position: input.position,
    skillLevel: input.skillLevel,
    bio: input.bio.trim() === "" ? null : input.bio,
    avatarUrl: input.avatarUrl.trim() === "" ? null : input.avatarUrl.trim(),
    ...coordinates,
  });

  if (result.success) return { data: result.data, errors: {} };

  const errors: FieldErrors = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0];
    if (typeof field === "string" && !(field in errors)) {
      errors[field as ProfileField] = issue.message;
    }
  }
  return { errors };
}

function ProfileForm({ profile, onDone, onSaved }: { profile: AuthUser; onDone: () => void; onSaved: () => void }) {
  const { setUser } = useAuth();
  const queryClient = useQueryClient();
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [position, setPosition] = useState<PlayerPosition | null>(profile.position);
  const [skillLevel, setSkillLevel] = useState<SkillLevel | null>(profile.skillLevel);
  const [bio, setBio] = useState(profile.bio ?? "");
  const [avatarUrl, setAvatarUrl] = useState(profile.avatarUrl ?? "");
  const [latitude, setLatitude] = useState(profile.lat?.toString() ?? "");
  const [longitude, setLongitude] = useState(profile.lng?.toString() ?? "");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const mutation = useMutation({
    mutationFn: (input: UpdateProfileInput) => api.updateMyProfile(input),
    onSuccess: (updated) => {
      queryClient.setQueryData(["me", updated.id], updated);
      setUser(updated);
      onSaved();
    },
  });

  function saveProfile() {
    const result = validateProfile({
      displayName,
      position,
      skillLevel,
      bio,
      avatarUrl,
      latitude,
      longitude,
    });
    setFieldErrors(result.errors);
    if (result.data) mutation.mutate(result.data);
  }

  return (
    <>
      <Text variant="overline" style={styles.sectionHeading}>
        Edit profile
      </Text>
      <Input
        label="Display name"
        value={displayName}
        error={fieldErrors.displayName}
        onChangeText={setDisplayName}
      />
      <ProfileChoiceField
        label="Preferred position"
        value={position}
        choices={POSITION_CHOICES}
        error={fieldErrors.position}
        onChange={setPosition}
      />
      <ProfileChoiceField
        label="Self-assessed skill level"
        value={skillLevel}
        choices={SKILL_CHOICES}
        error={fieldErrors.skillLevel}
        onChange={setSkillLevel}
      />
      <Input
        label="Player bio"
        placeholder="Playstyle, preferred foot, local pitch..."
        value={bio}
        error={fieldErrors.bio}
        onChangeText={setBio}
        multiline
        style={styles.bio}
      />
      <Input
        label="Avatar HTTPS URL"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        value={avatarUrl}
        error={fieldErrors.avatarUrl}
        onChangeText={setAvatarUrl}
      />
      <ProfileLocationFields
        latitude={latitude}
        longitude={longitude}
        latitudeError={fieldErrors.lat}
        longitudeError={fieldErrors.lng}
        onLatitudeChange={setLatitude}
        onLongitudeChange={setLongitude}
      />

      {mutation.isError ? (
        <Text color={colors.danger}>
          Could not save your profile. Your changes are still here; retry when ready.
        </Text>
      ) : null}

      <View style={styles.formActions}>
        <Button label="Cancel" variant="secondary" disabled={mutation.isPending} onPress={onDone} style={styles.flex} />
        <Button label="Save" loading={mutation.isPending} onPress={saveProfile} style={styles.flex} />
      </View>
    </>
  );
}

function Fact({ label, value }: { label: string; value: string | null }) {
  return (
    <View style={styles.fact} accessible accessibilityLabel={`${label}: ${value ?? "Not set"}`}>
      <Text variant="overline" color={colors.textSecondary}>
        {label}
      </Text>
      <Text variant="bodyMd" color={value ? colors.textPrimary : colors.textSecondary}>
        {value ?? "Not set"}
      </Text>
    </View>
  );
}

function ProfileView({ profile, saved, onEdit }: { profile: AuthUser; saved: boolean; onEdit: () => void }) {
  const { user, logout } = useAuth();
  const navigation = useNavigation<BottomTabNavigationProp<TabParamList>>();
  const [confirmingSignOut, setConfirmingSignOut] = useState(false);
  const completeness = getProfileCompleteness(profile);
  const teams = useQuery({ queryKey: ["myTeams"], queryFn: () => api.getMyTeams() });

  return (
    <>
      <View style={styles.header}>
        <Avatar name={profile.displayName} uri={profile.avatarUrl} size={72} ring />
        <View style={styles.flex}>
          <Text variant="titleM" numberOfLines={2}>
            {profile.displayName}
          </Text>
          <Text variant="caption" color={colors.textSecondary}>
            {profile.email}
          </Text>
        </View>
      </View>

      {saved ? (
        <Text color={colors.success} accessibilityRole="alert">
          Profile updated.
        </Text>
      ) : null}

      {completeness.message ? (
        <Card accent accessibilityRole="alert">
          <Text variant="titleS">Profile {completeness.percent}% complete</Text>
          <View style={styles.barTrack}>
            <View style={[styles.barFill, { width: `${completeness.percent}%` }]} />
          </View>
          <Text variant="bodyMd" color={colors.textSecondary}>
            {completeness.message}
          </Text>
          <Button label="Complete profile" size="sm" onPress={onEdit} style={styles.inlineButton} />
        </Card>
      ) : null}

      <Card>
        <Fact label="Skill level" value={profile.skillLevel ? SKILL_LABEL[profile.skillLevel] : null} />
        <Fact label="Position" value={profile.position ? POSITION_LABEL[profile.position] : null} />
        <Fact
          label="Location"
          value={describeLocation(profile.lat, profile.lng)}
        />
        <Fact label="Bio" value={profile.bio?.trim() || null} />
        <Button label="Edit profile" variant="secondary" onPress={onEdit} />
      </Card>

      <Text variant="overline" style={styles.sectionHeading}>
        My teams
      </Text>
      {teams.isLoading ? (
        <ProfileSkeleton message="Loading your teams…" />
      ) : teams.isError ? (
        <Card>
          <Text color={colors.danger}>Could not load your teams.</Text>
          <Button
            label="Try again"
            size="sm"
            onPress={() => void teams.refetch()}
            style={styles.inlineButton}
          />
        </Card>
      ) : teams.data && teams.data.length > 0 ? (
        teams.data.map((t) => {
          const s = summarizeTeamForList(t, user?.id);
          return (
            <Pressable
              key={t.id}
              style={styles.teamRow}
              onPress={() =>
                navigation.navigate("Teams", { screen: "TeamDetail", params: { teamId: t.id } })
              }
              accessibilityRole="button"
              accessibilityLabel={`${t.name}, ${s.positionLabel}, ${s.rating.isRated ? `rating ${s.rating.label}` : "Unranked"}. Open team.`}
            >
              <Avatar name={t.name} uri={t.logoUrl} size={40} />
              <Text variant="titleS" numberOfLines={2} style={styles.flex}>
                {t.name}
              </Text>
              <View style={styles.teamBadges}>
                <Badge label={s.positionLabel} tone={s.viewerIsCaptain ? "brand" : "neutral"} />
                <Badge
                  label={s.rating.isRated ? `${s.rating.label} Elo` : s.rating.label}
                  tone={s.rating.isRated ? "win" : "unranked"}
                />
              </View>
            </Pressable>
          );
        })
      ) : (
        <Text variant="bodyMd" color={colors.textSecondary}>
          You are not in a team yet. Create one or accept an invitation from the Teams tab.
        </Text>
      )}

      <View style={styles.signOut}>
        {confirmingSignOut ? (
          <>
            <Text variant="bodyMd" style={styles.centerText}>
              Sign out of FootConnect?
            </Text>
            <View style={styles.formActions}>
              <Button
                label="Cancel"
                variant="secondary"
                onPress={() => setConfirmingSignOut(false)}
                style={styles.flex}
              />
              <Button label="Sign out" variant="danger" onPress={() => void logout()} style={styles.flex} />
            </View>
          </>
        ) : (
          <Button label="Sign out" variant="ghost" onPress={() => setConfirmingSignOut(true)} />
        )}
      </View>
    </>
  );
}

function ProfileBody({
  profile,
  refreshing,
  onRefresh,
}: {
  profile: AuthUser;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  return (
    <ScrollView
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brand} />
      }
    >
      {editing ? (
        <ProfileForm
          profile={profile}
          onDone={() => setEditing(false)}
          onSaved={() => {
            setSaved(true);
            setEditing(false);
          }}
        />
      ) : (
        <ProfileView
          profile={profile}
          saved={saved}
          onEdit={() => {
            setSaved(false);
            setEditing(true);
          }}
        />
      )}
    </ScrollView>
  );
}

export function ProfileScreen() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data, isLoading, isError, refetch, isRefetching } = useQuery({
    queryKey: ["me", user?.id],
    queryFn: () => api.getMyProfile(),
    initialData: user ?? undefined,
    enabled: Boolean(user),
  });

  if (isError && !data) {
    return (
      <SafeAreaView style={[styles.safe, styles.center]} edges={["top"]}>
        <Text color={colors.danger}>Could not load your profile.</Text>
        <Button label="Try again" size="sm" onPress={() => void refetch()} style={styles.inlineButton} />
      </SafeAreaView>
    );
  }

  if (isLoading || !data) {
    return (
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <ProfileSkeleton />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ProfileBody
        key={data.id}
        profile={data}
        refreshing={isRefetching}
        onRefresh={() => {
          void refetch();
          void queryClient.invalidateQueries({ queryKey: ["myTeams"] });
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgBase },
  center: { justifyContent: "center", alignItems: "center" },
  content: { padding: spacing.gutter, paddingBottom: spacing.xxl, gap: spacing.sm },
  flex: { flex: 1 },
  header: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  fact: { marginBottom: spacing.sm },
  inlineButton: { marginTop: spacing.sm, alignSelf: "flex-start" },
  formActions: { flexDirection: "row", gap: spacing.sm },
  teamRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 56 },
  barTrack: { height: 6, borderRadius: radii.pill, backgroundColor: colors.borderSubtle, marginVertical: spacing.xs },
  barFill: { height: 6, borderRadius: radii.pill, backgroundColor: colors.brand },
  teamBadges: { alignItems: "flex-end", gap: spacing.xs },
  signOut: { marginTop: spacing.lg, gap: spacing.sm },
  bio: { height: 96, paddingTop: spacing.sm, textAlignVertical: "top" },
  centerText: { textAlign: "center" },
  sectionHeading: { marginTop: spacing.sm },
});
