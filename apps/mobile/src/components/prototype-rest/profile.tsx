/**
 * PROTOTYPE (#207): Profile in the Stadium direction. Throwaway.
 *
 * A "Player card": you as a portrait player card (position, skill level, area), your numbers,
 * then your Teams. Edit profile opens the whole form in a sheet.
 * B "Locker room": a short hero, then grouped rows (Player, Your Teams, Account). Each row opens
 * a sheet that edits that one field.
 *
 * In the sheet, Position and Skill level are tiles to tap instead of a select. Save is the lime
 * button and gives the success haptic.
 */
import type { AuthUser, PlayerPosition, SkillLevel } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { useNavigation, useRoute } from "@react-navigation/native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, CircleCheck, LogOut, MapPin, Pencil, type LucideIcon } from "lucide-react-native";
import * as React from "react";
import { AccessibilityInfo, Platform, RefreshControl, ScrollView, Text, View } from "react-native";
import Animated, { FadeIn, ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FormField, type InputRef } from "@/components/forms";
import { ConfirmDialog } from "@/components/screen";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ProfileLocationFields } from "../profile";
import { PlayerAvatar } from "../team";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth-context";
import { problemCountAnnouncement, problemFor } from "../../lib/form-problems";
import { checkProfile } from "../../lib/profile-form";
import { describeLocation } from "../../lib/profile-location";
import { queryKeys } from "../../lib/query-keys";
import { summarizeTeamForList } from "../../lib/team-summary";
import { FONT } from "../../theme/font-names";
import { Card, PageTopBar, Problem, StadiumPage, text } from "../prototype-play/kit";
import { success } from "../prototype-play/haptics";
import { PressBounce, tick, useCountUp } from "../prototype-shell/motion";
import { BigNumber, Eyebrow, GhostButton, LimeButton, Panel } from "../prototype-shell/parts";
import { TeamMark } from "../prototype-shell/TeamMark";

const POSITION_LABEL: Record<PlayerPosition, string> = { GK: "Goalkeeper", DEF: "Defender", MID: "Midfielder", FWD: "Forward", FLEX: "Any position" };
const POSITION_CODE: Record<PlayerPosition, string> = { GK: "GK", DEF: "DEF", MID: "MID", FWD: "FWD", FLEX: "ANY" };
const SKILL_LABEL: Record<SkillLevel, string> = { BEGINNER: "Beginner", INTERMEDIATE: "Intermediate", ADVANCED: "Advanced", PRO: "Pro" };
const SKILLS = Object.keys(SKILL_LABEL) as SkillLevel[];

export type ProfileField = "name" | "position" | "skill" | "bio" | "avatar" | "area";

function useProfile() {
  const { user, logout } = useAuth();
  const nav = useNavigation<any>();
  const params = (useRoute<any>().params ?? {}) as { saved?: number };
  const queryClient = useQueryClient();
  const me = useQuery({
    queryKey: queryKeys.me(user?.id ?? ""),
    queryFn: () => api.getMyProfile(),
    initialData: user ?? undefined,
    enabled: Boolean(user),
  });
  const teams = useQuery({ queryKey: queryKeys.myTeams, queryFn: () => api.getMyTeams() });
  const list = (teams.data ?? []).map((t) => ({ team: t, s: summarizeTeamForList(t, user?.id) }));
  const best = list.filter((t) => t.s.rating.isRated).sort((a, b) => b.team.competitive.rating - a.team.competitive.rating)[0];
  const [askSignOut, setAskSignOut] = React.useState(false);
  return {
    me,
    teams,
    list,
    best,
    captainOf: list.filter((t) => t.s.viewerIsCaptain).length,
    savedAt: params.saved,
    edit: (field?: ProfileField) => nav.navigate("ProfileEdit", { field }),
    openTeam: (teamId: string) => nav.navigate("TeamDetail", { teamId }),
    refresh: () => {
      void me.refetch();
      void queryClient.invalidateQueries({ queryKey: queryKeys.myTeams });
    },
    signOut: { open: askSignOut, set: setAskSignOut, go: () => void logout() },
  };
}
type ProfileData = ReturnType<typeof useProfile>;

/** "Profile saved", for a few seconds after a save. */
function SavedNote({ at }: { at?: number }) {
  const [show, setShow] = React.useState(false);
  React.useEffect(() => {
    if (!at) return;
    setShow(true);
    const id = setTimeout(() => setShow(false), 3500);
    return () => clearTimeout(id);
  }, [at]);
  return (
    <View accessibilityLiveRegion="polite" collapsable={false}>
      {show ? (
        <Animated.View entering={ZoomIn.springify().damping(12)} style={{ flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: "rgba(0,253,147,0.10)", borderWidth: 1, borderColor: "rgba(0,253,147,0.32)" }}>
          <Icon as={CircleCheck} aria-hidden color={colors.success} size={15} />
          <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 13, color: colors.success }}>Profile saved</Text>
        </Animated.View>
      ) : null}
    </View>
  );
}

/** The area callout, with room for its words to wrap (the iPhone pass found it cramped). */
function AreaCallout({ onAdd }: { onAdd: () => void }) {
  return (
    <Card style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Icon as={MapPin} aria-hidden color={colors.warning} size={20} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={text.strong}>Add your area</Text>
          <Text style={text.body}>Opponents are matched by distance, so Captains can find you.</Text>
        </View>
      </View>
      <LimeButton label="Add your area" onPress={onAdd} />
    </Card>
  );
}

function SkillPips({ level }: { level: SkillLevel | null }) {
  const n = level ? SKILLS.indexOf(level) + 1 : 0;
  return (
    <View style={{ flexDirection: "row", gap: 4 }}>
      {SKILLS.map((s, i) => (
        <View key={s} style={{ width: 18, height: 6, borderRadius: 3, backgroundColor: i < n ? colors.textPrimary : "rgba(255,255,255,0.12)" }} />
      ))}
    </View>
  );
}

function TeamsPanel({ d }: { d: ProfileData }) {
  return (
    <Panel title="Your Teams" count={d.list.length || undefined}>
      {d.teams.isPending ? (
        <Text style={[text.muted, { padding: 16 }]}>Loading…</Text>
      ) : d.list.length === 0 ? (
        <Text style={[text.body, { paddingHorizontal: 16, paddingBottom: 16 }]}>You're not in a Team yet. Create one or answer an invitation in the Team tab.</Text>
      ) : (
        d.list.map(({ team, s }) => (
          <PressBounce
            key={team.id}
            scaleTo={0.98}
            accessibilityRole="button"
            accessibilityLabel={`${team.name}, ${s.positionLabel}, ${s.rating.isRated ? `${s.rating.label} Elo` : "Unranked"}, ${s.record}`}
            onPress={() => d.openTeam(team.id)}
            style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.borderDefault }}
          >
            <TeamMark id={team.id} name={team.name} size={36} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text numberOfLines={1} style={text.rowTitle}>{team.name}</Text>
              <Text style={text.muted}>
                {s.positionLabel} · {s.record}
              </Text>
            </View>
            <BigNumber value={s.rating.isRated ? s.rating.label : "–"} unit={s.rating.isRated ? "Elo" : "Unranked"} size={22} />
            <Icon as={ChevronRight} aria-hidden color={colors.textMuted} size={18} />
          </PressBounce>
        ))
      )}
    </Panel>
  );
}

function SignOut({ d }: { d: ProfileData }) {
  return (
    <>
      <GhostButton label="Sign out" icon={LogOut} onPress={() => d.signOut.set(true)} />
      <ConfirmDialog
        open={d.signOut.open}
        onOpenChange={d.signOut.set}
        title="Sign out?"
        description="You'll need your email and password to sign in again."
        confirmLabel="Sign out"
        cancelLabel="Stay signed in"
        onConfirm={d.signOut.go}
      />
    </>
  );
}

function Loaded({ d, children }: { d: ProfileData; children: (p: AuthUser) => React.ReactNode }) {
  if (!d.me.data)
    return d.me.isError ? (
      <Card style={{ gap: 10 }}>
        <Text style={text.strong}>Couldn't load your profile.</Text>
        <GhostButton label="Try again" onPress={d.refresh} />
      </Card>
    ) : (
      <Text style={text.muted}>Loading…</Text>
    );
  return <>{children(d.me.data)}</>;
}

// ---------------------------------------------------------------------------
// A: Player card
// ---------------------------------------------------------------------------

function PlayerCard({ p, d }: { p: AuthUser; d: ProfileData }) {
  const area = describeLocation(p.lat, p.lng);
  const teamsN = useCountUp(d.teams.data ? d.list.length : null, { from: 0 });
  const bestElo = useCountUp(d.best ? d.best.team.competitive.rating : null);
  return (
    <View
      style={{
        borderRadius: 26,
        overflow: "hidden",
        backgroundColor: colors.surfacePanel,
        borderWidth: 1,
        borderColor: colors.borderStrong,
        shadowColor: "#000",
        shadowOpacity: 0.6,
        shadowRadius: 22,
        shadowOffset: { width: 0, height: 14 },
      }}
    >
      {/* The card's top: a floodlit band, neutral so lime stays for the one action. */}
      <View style={{ paddingTop: 22, paddingBottom: 18, paddingHorizontal: 20, backgroundColor: colors.surfaceContainerHigh, flexDirection: "row", gap: 16, alignItems: "flex-end" }}>
        <View style={{ alignItems: "center", gap: 2 }}>
          <BigNumber value={p.position ? POSITION_CODE[p.position] : "–"} size={42} />
          <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 11.5, color: colors.textSecondary }}>{p.position ? POSITION_LABEL[p.position] : "Position not set"}</Text>
        </View>
        <View style={{ flex: 1, alignItems: "flex-end" }}>
          <PlayerAvatar name={p.displayName} uri={p.avatarUrl} className="size-24" />
        </View>
      </View>
      <View style={{ padding: 20, gap: 14 }}>
        <View>
          <Text accessibilityRole="header" numberOfLines={2} style={{ fontFamily: FONT.heading, fontSize: 36, lineHeight: 38, color: colors.textPrimary, textTransform: "uppercase" }}>
            {p.displayName}
          </Text>
          <Text style={text.muted}>{p.email}</Text>
        </View>
        <View style={{ flexDirection: "row", gap: 18 }}>
          <View accessible accessibilityLabel={`Skill level, ${p.skillLevel ? SKILL_LABEL[p.skillLevel] : "not set"}`} style={{ gap: 6 }}>
            <Eyebrow>Skill level</Eyebrow>
            <SkillPips level={p.skillLevel} />
            <Text style={text.strong}>{p.skillLevel ? SKILL_LABEL[p.skillLevel] : "Not set"}</Text>
          </View>
          <View accessible accessibilityLabel={`Area, ${area ?? "not set"}`} style={{ flex: 1, gap: 6 }}>
            <Eyebrow>Area</Eyebrow>
            <View style={{ flexDirection: "row", gap: 5, alignItems: "flex-start" }}>
              <Icon as={MapPin} aria-hidden color={area ? colors.textSecondary : colors.warning} size={15} />
              <Text style={[text.strong, { flex: 1 }, !area && { color: colors.warning }]}>{area ?? "Not set"}</Text>
            </View>
          </View>
        </View>
        {p.bio?.trim() ? <Text style={text.body}>{p.bio.trim()}</Text> : null}
        <View style={{ flexDirection: "row", borderTopWidth: 1, borderTopColor: colors.borderDefault, paddingTop: 14 }}>
          <Stat label="Teams" value={teamsN === null ? "–" : String(teamsN)} />
          <Stat label="Captain of" value={String(d.captainOf)} />
          <Stat label="Best Elo" value={bestElo === null ? "–" : String(bestElo)} hint={d.best?.team.name} />
        </View>
      </View>
    </View>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <View accessible accessibilityLabel={`${label}, ${value}${hint ? `, ${hint}` : ""}`} style={{ flex: 1, gap: 2 }}>
      <Eyebrow>{label}</Eyebrow>
      <BigNumber value={value} size={30} />
      {hint ? <Text numberOfLines={1} style={[text.muted, { fontSize: 11.5 }]}>{hint}</Text> : null}
    </View>
  );
}

export function ProfileCardA() {
  const d = useProfile();
  return (
    <StadiumPage topBar={<PageTopBar title="Profile" back={false} />} scroll={{ refreshControl: <RefreshControl refreshing={d.me.isRefetching} onRefresh={d.refresh} tintColor={colors.textPrimary} /> }}>
      <Loaded d={d}>
        {(p) => {
          const noArea = describeLocation(p.lat, p.lng) === null;
          return (
            <>
              <SavedNote at={d.savedAt} />
              <PlayerCard p={p} d={d} />
              {noArea ? <AreaCallout onAdd={() => d.edit("area")} /> : null}
              {noArea ? <GhostButton label="Edit profile" icon={Pencil} onPress={() => d.edit()} /> : <LimeButton label="Edit profile" onPress={() => d.edit()} />}
              <TeamsPanel d={d} />
              <SignOut d={d} />
            </>
          );
        }}
      </Loaded>
    </StadiumPage>
  );
}

// ---------------------------------------------------------------------------
// B: Locker room
// ---------------------------------------------------------------------------

function FieldRow({ icon, label, value, onPress }: { icon: LucideIcon; label: string; value: string | null; onPress?: () => void }) {
  const body = (
    <>
      <Icon as={icon} aria-hidden color={colors.textMuted} size={18} />
      <View style={{ flex: 1, gap: 1 }}>
        <Eyebrow>{label}</Eyebrow>
        <Text numberOfLines={2} style={[text.strong, !value && { color: colors.textMuted }]}>{value ?? "Not set"}</Text>
      </View>
      {onPress ? (
        value ? <Icon as={ChevronRight} aria-hidden color={colors.textMuted} size={18} /> : <Text style={text.link}>Add</Text>
      ) : null}
    </>
  );
  const style = { flexDirection: "row" as const, alignItems: "center" as const, gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.borderDefault };
  if (!onPress)
    return (
      <View accessible accessibilityLabel={`${label}, ${value ?? "Not set"}`} style={style}>
        {body}
      </View>
    );
  return (
    <PressBounce scaleTo={0.98} accessibilityRole="button" accessibilityLabel={`${label}, ${value ?? "Not set"}. Edit`} onPress={onPress} style={style}>
      {body}
    </PressBounce>
  );
}

export function ProfileLockerB() {
  const d = useProfile();
  return (
    <StadiumPage topBar={<PageTopBar title="Profile" back={false} />} scroll={{ refreshControl: <RefreshControl refreshing={d.me.isRefetching} onRefresh={d.refresh} tintColor={colors.textPrimary} /> }}>
      <Loaded d={d}>
        {(p) => {
          const area = describeLocation(p.lat, p.lng);
          return (
            <>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
                <PlayerAvatar name={p.displayName} uri={p.avatarUrl} className="size-20" />
                <View style={{ flex: 1 }}>
                  <Text accessibilityRole="header" numberOfLines={2} style={{ fontFamily: FONT.heading, fontSize: 30, lineHeight: 32, color: colors.textPrimary, textTransform: "uppercase" }}>
                    {p.displayName}
                  </Text>
                  <Text style={text.muted}>
                    {p.position ? POSITION_LABEL[p.position] : "Position not set"} · {p.skillLevel ? SKILL_LABEL[p.skillLevel] : "Skill level not set"}
                  </Text>
                </View>
              </View>
              <Card style={{ flexDirection: "row", paddingVertical: 14 }}>
                <Stat label="Teams" value={String(d.list.length)} />
                <Stat label="Captain of" value={String(d.captainOf)} />
                <Stat label="Best Elo" value={d.best ? String(d.best.team.competitive.rating) : "–"} hint={d.best?.team.name} />
              </Card>
              <SavedNote at={d.savedAt} />
              {area === null ? <AreaCallout onAdd={() => d.edit("area")} /> : null}
              <Panel title="Player">
                <FieldRow icon={CircleCheck} label="Position" value={p.position ? POSITION_LABEL[p.position] : null} onPress={() => d.edit("position")} />
                <FieldRow icon={CircleCheck} label="Skill level" value={p.skillLevel ? SKILL_LABEL[p.skillLevel] : null} onPress={() => d.edit("skill")} />
                <FieldRow icon={MapPin} label="Area" value={area} onPress={() => d.edit("area")} />
                <FieldRow icon={Pencil} label="About you" value={p.bio?.trim() || null} onPress={() => d.edit("bio")} />
              </Panel>
              <TeamsPanel d={d} />
              <Panel title="Account">
                <FieldRow icon={Pencil} label="Name" value={p.displayName} onPress={() => d.edit("name")} />
                <FieldRow icon={Pencil} label="Picture link" value={p.avatarUrl} onPress={() => d.edit("avatar")} />
                <FieldRow icon={CircleCheck} label="Email" value={p.email} />
              </Panel>
              <SignOut d={d} />
            </>
          );
        }}
      </Loaded>
    </StadiumPage>
  );
}

// ---------------------------------------------------------------------------
// The edit sheet (A: every field; B: the one field tapped)
// ---------------------------------------------------------------------------

function Tiles<T extends string>({ label, value, options, onChange }: { label: string; value: T | null; options: { value: T; code: string; label: string }[]; onChange: (v: T | null) => void }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 14, color: colors.textPrimary }}>{label}</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {options.map((o) => {
          const on = o.value === value;
          return (
            <PressBounce
              key={o.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={o.label}
              onPress={() => {
                tick();
                onChange(on ? null : o.value);
              }}
              style={{ flexGrow: 1, minWidth: 64, paddingVertical: 10, paddingHorizontal: 8, alignItems: "center", gap: 2, borderRadius: 14, backgroundColor: on ? colors.textPrimary : "rgba(255,255,255,0.04)", borderWidth: 1, borderColor: on ? colors.textPrimary : colors.borderStrong }}
            >
              <Text style={{ fontFamily: FONT.heading, fontSize: 20, color: on ? colors.bgBase : colors.textPrimary }}>{o.code}</Text>
              <Text numberOfLines={1} style={{ fontFamily: FONT.sansMedium, fontSize: 11, color: on ? colors.bgBase : colors.textSecondary }}>{o.label}</Text>
            </PressBounce>
          );
        })}
      </View>
      <Text style={text.muted}>Tap the chosen one again to leave it unset.</Text>
    </View>
  );
}

const TITLE: Record<ProfileField, string> = { name: "Your name", position: "Position", skill: "Skill level", bio: "About you", avatar: "Picture link", area: "Your area" };

export function ProfileEditSheet() {
  const nav = useNavigation<any>();
  const { field } = (useRoute<any>().params ?? {}) as { field?: ProfileField };
  const { user, setUser } = useAuth();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const profile = (queryClient.getQueryData(queryKeys.me(user?.id ?? "")) as AuthUser | undefined) ?? user!;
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
  const show = (f: ProfileField) => !field || field === f;

  const save = useMutation({
    mutationFn: (input: Parameters<typeof api.updateMyProfile>[0]) => api.updateMyProfile(input),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.me(updated.id), updated);
      setUser(updated);
      success();
      nav.popTo("ProfileMain", { saved: Date.now() });
    },
  });
  const checked = checkProfile({ displayName, bio, position, skillLevel, avatarUrl, latitude, longitude });
  const problems = attempted && !checked.ok ? checked.problems : [];
  const error = (f: string) => problemFor(problems, f);
  const submit = () => {
    setAttempted(true);
    if (!checked.ok) {
      refs[checked.problems[0]!.field as keyof typeof refs]?.current?.focus();
      if (Platform.OS !== "web") AccessibilityInfo.announceForAccessibilityWithOptions(problemCountAnnouncement(checked.problems.length), { queue: true });
      return;
    }
    save.mutate(checked.input);
  };

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingBottom: Math.max(insets.bottom, 16) + 8, gap: 18 }}>
      <Text accessibilityRole="header" style={{ fontFamily: FONT.heading, fontSize: 26, color: colors.textPrimary, textTransform: "uppercase" }}>
        {field ? TITLE[field] : "Edit profile"}
      </Text>
      <Problem title={save.isError ? "Couldn't save your profile" : null} detail="Your changes are still here. Try again." />
      {show("name") ? (
        <FormField label="Name" nativeID="p-name" error={error("displayName")}>
          <Input ref={refs.displayName} autoFocus={field === "name"} value={displayName} onChangeText={setDisplayName} aria-labelledby="p-name" accessibilityLabel="Name" className={error("displayName") ? "border-destructive min-h-12" : "min-h-12"} autoComplete="name" />
        </FormField>
      ) : null}
      {show("position") ? (
        <Tiles
          label="Position"
          value={position}
          onChange={setPosition}
          options={(Object.keys(POSITION_LABEL) as PlayerPosition[]).map((v) => ({ value: v, code: POSITION_CODE[v], label: POSITION_LABEL[v] }))}
        />
      ) : null}
      {show("skill") ? (
        <Tiles label="Skill level" value={skillLevel} onChange={setSkillLevel} options={SKILLS.map((v, i) => ({ value: v, code: `${i + 1}`, label: SKILL_LABEL[v] }))} />
      ) : null}
      {show("bio") ? (
        <FormField label="About you" nativeID="p-bio" optional description={`${bio.length} of 500 characters.`} error={error("bio")}>
          <Textarea ref={refs.bio} autoFocus={field === "bio"} value={bio} onChangeText={setBio} aria-labelledby="p-bio" accessibilityLabel="About you" className={error("bio") ? "border-destructive" : undefined} />
        </FormField>
      ) : null}
      {show("avatar") ? (
        <FormField label="Picture link" nativeID="p-avatar" optional description="A link that starts with https://." error={error("avatarUrl")}>
          <Input ref={refs.avatarUrl} autoFocus={field === "avatar"} value={avatarUrl} onChangeText={setAvatarUrl} aria-labelledby="p-avatar" accessibilityLabel="Picture link" className={error("avatarUrl") ? "border-destructive min-h-12" : "min-h-12"} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
        </FormField>
      ) : null}
      {show("area") ? (
        <View style={{ gap: 8 }}>
          <Text style={text.body}>Your area. Opponents are matched by distance.</Text>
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
      ) : null}
      {/* A problem in a field this sheet hides would block Save silently, so it's said here. */}
      {field && problems.some((pr) => !["displayName", "bio", "avatarUrl", "latitude", "longitude"].includes(pr.field)) ? (
        <Animated.View entering={FadeIn}>
          <Text style={[text.muted, { color: colors.alert }]}>Another field needs fixing. Open Edit profile.</Text>
        </Animated.View>
      ) : null}
      <LimeButton label={save.isPending ? "Saving…" : "Save"} onPress={() => !save.isPending && submit()} />
      <GhostButton label="Cancel" onPress={() => nav.goBack()} />
    </ScrollView>
  );
}
