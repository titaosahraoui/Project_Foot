import { FormField, type InputRef } from "@/components/forms";
import { ScreenState } from "@/components/screen";
import { Button, Eyebrow, haptics } from "@/components/stadium";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { City, Coordinates, PlayerPosition, SkillLevel, UpdateProfileInput } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleAlert } from "lucide-react-native";
import * as React from "react";
import { AccessibilityInfo, Platform, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ChoiceTiles, WhereYouPlayFields } from "../components/profile";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth-context";
import { problemCountAnnouncement, problemFor } from "../lib/form-problems";
import { bioCount, POSITIONS, positionWord, SKILL_LEVELS, skillWord } from "../lib/profile-card";
import { checkProfile } from "../lib/profile-form";
import { queryKeys } from "../lib/query-keys";
import { saveProblem } from "../lib/save-problem";
import type { ProfileStackParamList } from "../navigation";
import { FONT } from "../theme/font-names";

type Props = NativeStackScreenProps<ProfileStackParamList, "ProfileEdit">;

const POSITION_CHOICES = POSITIONS.map((value) => ({ value, label: positionWord(value), short: value }));
const SKILL_CHOICES = SKILL_LEVELS.map((value) => ({ value, label: skillWord(value) }));

/**
 * Edit profile, a form sheet in Profile's stack: Name; Position and Skill level as tiles; About you
 * with its count; Picture link; where you play. The lime Save gives the success haptic and returns to
 * the Player card with "Profile saved". "Choose your cities" opens it at where you play.
 */
export function ProfileEditScreen({ navigation, route }: Props) {
  const { user, setUser } = useAuth();
  const queryClient = useQueryClient();
  const insets = useSafeAreaInsets();
  const me = useQuery({
    queryKey: queryKeys.me(user?.id ?? ""),
    queryFn: () => api.getMyProfile(),
    initialData: user ?? undefined,
    enabled: Boolean(user),
  });
  const profile = me.data;

  const [displayName, setDisplayName] = React.useState(profile?.displayName ?? "");
  const [position, setPosition] = React.useState<PlayerPosition | null>(profile?.position ?? null);
  const [skillLevel, setSkillLevel] = React.useState<SkillLevel | null>(profile?.skillLevel ?? null);
  const [bio, setBio] = React.useState(profile?.bio ?? "");
  const [avatarUrl, setAvatarUrl] = React.useState(profile?.avatarUrl ?? "");
  // Undefined until touched, so a save sends only what the Player changed here.
  const [cities, setCities] = React.useState<City[]>();
  const [location, setLocation] = React.useState<Coordinates | null>();
  const [attempted, setAttempted] = React.useState(false);
  const refs = {
    displayName: React.useRef<InputRef>(null),
    bio: React.useRef<InputRef>(null),
    avatarUrl: React.useRef<InputRef>(null),
  };
  const scroll = React.useRef<React.ComponentRef<typeof ScrollView>>(null);
  const placeRef = React.useRef<React.ComponentRef<typeof View>>(null);
  const placeY = React.useRef(0);
  const showPlace = () => {
    scroll.current?.scrollTo({ y: Math.max(placeY.current - 16, 0), animated: true });
    if (Platform.OS !== "web" && placeRef.current) AccessibilityInfo.sendAccessibilityEvent(placeRef.current, "focus");
  };

  React.useEffect(() => {
    if (!route.params?.focusCities) return;
    // Wait for the sheet to finish opening before scrolling to the cities.
    const timer = setTimeout(showPlace, 450);
    return () => clearTimeout(timer);
  }, [route.params?.focusCities]);

  const save = useMutation({
    mutationFn: (input: UpdateProfileInput) => api.updateMyProfile(input),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.me(updated.id), updated);
      setUser(updated);
      haptics.success();
      navigation.popTo("ProfileMain", { savedAt: Date.now() });
    },
    onError: () => {
      if (Platform.OS === "ios") {
        AccessibilityInfo.announceForAccessibilityWithOptions("Couldn't save your profile", { queue: true });
      }
    },
  });

  if (!profile) return <ScreenState state="loading" />;

  // Problems appear after the first Save, then update as the Player types.
  const checked = checkProfile({ displayName, bio, position, skillLevel, avatarUrl, savedCities: profile.cities, cities, location });
  const problems = attempted && !checked.ok ? checked.problems : [];
  const error = (field: string) => problemFor(problems, field);
  const count = bioCount(bio);

  const submit = () => {
    if (save.isPending) return;
    setAttempted(true);
    if (!checked.ok) {
      const first = checked.problems[0]!.field;
      if (first === "cities") showPlace();
      else refs[first as keyof typeof refs]?.current?.focus();
      if (Platform.OS !== "web") {
        AccessibilityInfo.announceForAccessibilityWithOptions(problemCountAnnouncement(checked.problems.length), {
          queue: true,
        });
      }
      return;
    }
    save.mutate(checked.input);
  };

  return (
    <ScrollView
      ref={scroll}
      className="bg-background"
      keyboardShouldPersistTaps="handled"
      // iOS: the field being typed in stays above the keyboard, and the sheet still scrolls.
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={{ padding: 20, paddingBottom: Math.max(insets.bottom, 16) + 8, gap: 18 }}
    >
      <View accessibilityRole="header" accessible style={{ gap: 2 }}>
        <Eyebrow>Your Player card</Eyebrow>
        <Text style={{ fontFamily: FONT.heading, fontSize: 30, textTransform: "uppercase", color: colors.textPrimary }}>Edit profile</Text>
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

      <ChoiceTiles label="Position" value={position} choices={POSITION_CHOICES} columns={3} onChange={setPosition} />
      <ChoiceTiles label="Skill level" value={skillLevel} choices={SKILL_CHOICES} columns={2} onChange={setSkillLevel} />

      <FormField label="About you" nativeID="profile-bio" optional error={error("bio")}>
        <Textarea
          ref={refs.bio}
          value={bio}
          onChangeText={setBio}
          aria-labelledby="profile-bio"
          accessibilityLabel="About you"
          aria-invalid={Boolean(error("bio"))}
          className={error("bio") ? "border-destructive" : undefined}
        />
        <Text
          accessibilityLabel={`${count.text.replace(" / ", " of ")} characters`}
          style={{ alignSelf: "flex-end", fontFamily: FONT.sansMedium, fontSize: 13, color: count.over ? colors.loss : colors.textMuted, fontVariant: ["tabular-nums"] }}
        >
          {count.text}
        </Text>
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

      <View
        style={{ gap: 12 }}
        onLayout={(event) => {
          placeY.current = event.nativeEvent.layout.y;
        }}
      >
        <View ref={placeRef} accessible accessibilityRole="header">
          <Text style={{ fontFamily: FONT.heading, fontSize: 20, letterSpacing: 0.4, textTransform: "uppercase", color: colors.textPrimary }}>
            Where you play
          </Text>
        </View>
        <WhereYouPlayFields
          profile={profile}
          cities={cities ?? profile.cities}
          onCitiesChange={setCities}
          location={location}
          onLocationChange={setLocation}
          error={error("cities")}
        />
      </View>

      <View accessibilityLiveRegion="polite" collapsable={false}>
        {save.isError ? (
          <View style={{ flexDirection: "row", gap: 10, padding: 12, borderRadius: 14, backgroundColor: colors.lossBg }}>
            <Icon as={CircleAlert} aria-hidden color={colors.loss} size={18} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 15, color: colors.textPrimary }}>Couldn't save your profile</Text>
              <Text style={{ fontFamily: FONT.sans, fontSize: 14, color: colors.textSecondary }}>{saveProblem(save.error)}</Text>
            </View>
          </View>
        ) : null}
      </View>

      <View style={{ gap: 10 }}>
        <Button variant="lime" label="Save" haptic="none" busy={save.isPending} onPress={submit} />
        <Button variant="outline" label="Cancel" disabled={save.isPending} onPress={() => navigation.goBack()} />
      </View>
    </ScrollView>
  );
}
