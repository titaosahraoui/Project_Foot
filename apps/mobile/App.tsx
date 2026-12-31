import "./global.css";

import * as React from "react";
import { useCallback } from "react";
import { ActivityIndicator, View } from "react-native";
import { PortalHost } from "@rn-primitives/portal";
import { Uniwind } from "uniwind";
import { StatusBar } from "expo-status-bar";
import {
  NavigationContainer,
  useNavigation,
  useNavigationContainerRef,
  type NavigationContainerRefWithCurrent,
  type NavigationProp,
  type ParamListBase,
  type Theme as NavTheme,
} from "@react-navigation/native";
import { createNativeStackNavigator, type NativeStackNavigationOptions } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import * as SplashScreen from "expo-splash-screen";

import type { AuthUser } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { fontMap } from "./src/theme/fonts";
import { WaitingPromotion } from "@/components/promotion";
import { BellButton, Backdrop, stadiumHeader, TabBar } from "@/components/stadium";
import { bookingHeaderTitle } from "@/components/booking";
import { FONT } from "./src/theme/font-names";
import { badgeText, tabAccessibilityLabel } from "./src/lib/tab-badge";
import { SHARED_PAGES, type SharedPage } from "./src/lib/shared-pages";
import { floatingBarInset } from "./src/lib/tab-bar";
import { forgetWait, noteTouch } from "./src/lib/player-activity";
import { queryKeys } from "./src/lib/query-keys";
import { presentActions } from "./src/lib/home-actions";
import { teamsCaptainedBy } from "./src/lib/team-summary";
import { api } from "./src/lib/api";
import { AuthProvider, useAuth } from "./src/lib/auth-context";
import { useClearIcon, useOpenedPushes, usePhonePushes, usePushOffer } from "./src/lib/use-push";
import { useTeamLinks } from "./src/lib/use-team-links";
import { useUnreadCount } from "./src/lib/use-unread-count";
import { useWhereYouPlayQuestion } from "./src/lib/use-where-you-play-question";
import type {
  AuthStackParamList,
  HomeStackParamList,
  PlayStackParamList,
  ProfileStackParamList,
  TabParamList,
  TeamsStackParamList,
} from "./src/navigation";
import { FinishSignInScreen } from "./src/screens/FinishSignInScreen";
import { LoginScreen } from "./src/screens/LoginScreen";
import { RegisterScreen } from "./src/screens/RegisterScreen";
import { DeleteAccountScreen } from "./src/screens/DeleteAccountScreen";
import { HomeScreen } from "./src/screens/HomeScreen";
import { PlayScreen } from "./src/screens/PlayScreen";
import { UpcomingMatchesScreen } from "./src/screens/UpcomingMatchesScreen";
import { MatchDetailScreen } from "./src/screens/MatchDetailScreen";
import { SubmitScoreScreen } from "./src/screens/SubmitScoreScreen";
import { DisputeScoreScreen } from "./src/screens/DisputeScoreScreen";
import { LookingForMatchListScreen } from "./src/screens/LookingForMatchListScreen";
import { LookingForMatchEditorScreen } from "./src/screens/LookingForMatchEditorScreen";
import { RecommendedOpponentsScreen } from "./src/screens/RecommendedOpponentsScreen";
import { TeamCardScreen } from "./src/screens/TeamCardScreen";
import { ChallengesScreen } from "./src/screens/ChallengesScreen";
import { ChallengeDetailScreen } from "./src/screens/ChallengeDetailScreen";
import { BookingReviewScreen } from "./src/screens/BookingReviewScreen";
import { ChooseGameOptionScreen } from "./src/screens/ChooseGameOptionScreen";
import { ChoosePitchScreen } from "./src/screens/ChoosePitchScreen";
import { ChooseSlotScreen } from "./src/screens/ChooseSlotScreen";
import { ProfileScreen } from "./src/screens/ProfileScreen";
import { ProfileEditScreen } from "./src/screens/ProfileEditScreen";
import { SignInMethodsScreen } from "./src/screens/SignInMethodsScreen";
import { NotificationSettingsScreen } from "./src/screens/NotificationSettingsScreen";
import { TeamsListScreen } from "./src/screens/TeamsListScreen";
import { CreateTeamScreen } from "./src/screens/CreateTeamScreen";
import { TeamDetailScreen } from "./src/screens/TeamDetailScreen";
import { InvitationsScreen } from "./src/screens/InvitationsScreen";
import { JoinTeamScreen } from "./src/screens/JoinTeamScreen";
import { LineupPickScreen } from "./src/screens/LineupPickScreen";
import { YourTeamsScreen } from "./src/screens/YourTeamsScreen";
import { OutcomeReviewScreen } from "./src/screens/OutcomeReviewScreen";
import { LeaderboardScreen } from "./src/screens/LeaderboardScreen";
import { DivisionLadderScreen } from "./src/screens/DivisionLadderScreen";
import { NotificationsScreen } from "./src/screens/NotificationsScreen";
import { PushOfferScreen } from "./src/screens/PushOfferScreen";
import { TournamentScreen } from "./src/screens/TournamentScreen";
import { EnterTournamentScreen } from "./src/screens/EnterTournamentScreen";
import { HostTournamentScreen } from "./src/screens/HostTournamentScreen";
import { HostPitchScreen } from "./src/screens/HostPitchScreen";
import { TournamentProposalScreen } from "./src/screens/TournamentProposalScreen";
import { OpenEntriesScreen } from "./src/screens/OpenEntriesScreen";
import { EditTournamentScreen } from "./src/screens/EditTournamentScreen";
import { TournamentReasonScreen } from "./src/screens/TournamentReasonScreen";
import { WhereYouPlayScreen } from "./src/screens/WhereYouPlayScreen";

// The app has one theme. RNR's components use dark: classes, so force dark before the first render.
Uniwind.setTheme("dark");

SplashScreen.preventAutoHideAsync().catch(() => undefined);

const queryClient = new QueryClient();
const AuthStack = createNativeStackNavigator<AuthStackParamList>();
const HomeStack = createNativeStackNavigator<HomeStackParamList>();
const TeamStack = createNativeStackNavigator<TeamsStackParamList>();
const PlayStack = createNativeStackNavigator<PlayStackParamList>();
const ProfileStack = createNativeStackNavigator<ProfileStackParamList>();
const Tab = createBottomTabNavigator<TabParamList>();

const navTheme: NavTheme = {
  dark: true,
  colors: {
    primary: colors.primaryContainer,
    background: colors.bgBase,
    card: colors.surfaceContainerHigh,
    text: colors.onSurface,
    border: colors.borderSubtle,
    notification: colors.primaryContainer,
  },
  fonts: {
    regular: { fontFamily: FONT.sans, fontWeight: "400" },
    medium: { fontFamily: FONT.sansMedium, fontWeight: "500" },
    bold: { fontFamily: FONT.sansSemibold, fontWeight: "600" },
    heavy: { fontFamily: FONT.sansBold, fontWeight: "700" },
  },
};

const stackScreenOptions = {
  header: stadiumHeader,
  headerBackButtonDisplayMode: "minimal",
} as const;

const sheetOptions = {
  presentation: "formSheet",
  sheetAllowedDetents: "fitToContents",
  sheetGrabberVisible: true,
  headerShown: false,
} as const;

/**
 * Every page in a tab's stack sits on the stadium at night, and stops above the floating tab bar
 * and the home indicator. A page with a transparent header (Home) scrolls under both bars and pads
 * its own content. Sheets draw their own surface and sit above the bar.
 */
function ScreenLayout({
  children,
  options,
}: {
  children: React.ReactNode;
  options: { presentation?: string; headerTransparent?: boolean };
}) {
  const insets = useSafeAreaInsets();
  if (options.presentation === "formSheet") return <>{children}</>;
  return (
    <View style={{ flex: 1, paddingBottom: options.headerTransparent ? 0 : floatingBarInset(insets.bottom) }}>
      <Backdrop />
      {children}
    </View>
  );
}

/**
 * React Navigation calls `screenLayout` as a plain function, once per open page, while the navigator
 * renders. Return an element, so ScreenLayout's hooks belong to ScreenLayout and not to the navigator.
 */
const screenLayout = (props: React.ComponentProps<typeof ScreenLayout>) => <ScreenLayout {...props} />;

/** A shared page's screen and options. The record's type makes the compiler list every page in SHARED_PAGES. */
const SHARED_SCREENS: Record<
  SharedPage,
  { component: React.ComponentType<any>; options: NativeStackNavigationOptions }
> = {
  UpcomingMatches: { component: UpcomingMatchesScreen, options: { title: "Matches" } },
  MatchDetail: { component: MatchDetailScreen, options: { title: "Match" } },
  SubmitScore: { component: SubmitScoreScreen, options: { title: "Submit the score", ...sheetOptions } },
  DisputeScore: { component: DisputeScoreScreen, options: { title: "Dispute the score", ...sheetOptions } },
  ChallengeDetail: { component: ChallengeDetailScreen, options: { title: "Challenge" } },
  TeamDetail: { component: TeamDetailScreen, options: { title: "Team" } },
  Leaderboard: { component: LeaderboardScreen, options: { title: "Leaderboard" } },
  ChoosePitch: { component: ChoosePitchScreen, options: { title: "Book a Pitch", headerTitle: bookingHeaderTitle(1) } },
  ChooseGameOption: { component: ChooseGameOptionScreen, options: { title: "Book a Pitch", headerTitle: bookingHeaderTitle(2) } },
  ChooseSlot: { component: ChooseSlotScreen, options: { title: "Book a Pitch", headerTitle: bookingHeaderTitle(3) } },
  BookingReview: { component: BookingReviewScreen, options: { title: "Review Booking", ...sheetOptions } },
  OutcomeReview: { component: OutcomeReviewScreen, options: { title: "Booking outcome", ...sheetOptions } },
  TeamCard: { component: TeamCardScreen, options: { title: "Team card", ...sheetOptions } },
  RecommendedOpponents: { component: RecommendedOpponentsScreen, options: { title: "Opponents" } },
  LookingForMatchEditor: { component: LookingForMatchEditorScreen, options: { title: "New window" } },
  CreateTeam: { component: CreateTeamScreen, options: { title: "New Team" } },
  Invitations: { component: InvitationsScreen, options: { title: "Invitations" } },
  JoinTeam: { component: JoinTeamScreen, options: { title: "Join a Team" } },
  LineupPick: { component: LineupPickScreen, options: { title: "Choose a Player", ...sheetOptions } },
  DivisionLadder: { component: DivisionLadderScreen, options: { title: "Divisions", ...sheetOptions } },
  // What it says about location changes its height, so the sheet opens full height and scrolls.
  // It needs an answer, so it has no grabber and no swipe.
  WhereYouPlay: {
    component: WhereYouPlayScreen,
    options: {
      title: "Where do you play?",
      ...sheetOptions,
      sheetAllowedDetents: [1],
      sheetGrabberVisible: false,
      gestureEnabled: false,
    },
  },
  PushOffer: { component: PushOfferScreen, options: { title: "Know when they answer", ...sheetOptions } },
  Tournament: { component: TournamentScreen, options: { title: "Tournament" } },
  // Up to 62 dates, so the sheet opens full height and scrolls.
  EnterTournament: { component: EnterTournamentScreen, options: { title: "Ask to enter", ...sheetOptions, sheetAllowedDetents: [1] } },
  HostTournament: { component: HostTournamentScreen, options: { title: "Host a tournament" } },
  HostPitch: { component: HostPitchScreen, options: { title: "Choose a Pitch", ...sheetOptions, sheetAllowedDetents: [1] } },
  TournamentProposal: { component: TournamentProposalScreen, options: { title: "Your proposal" } },
  OpenEntries: { component: OpenEntriesScreen, options: { title: "Open entries" } },
  EditTournament: { component: EditTournamentScreen, options: { title: "Edit the tournament" } },
  TournamentReason: { component: TournamentReasonScreen, options: { title: "Give a reason", ...sheetOptions } },
};

/**
 * The pages every tab's stack holds (SHARED_PAGES): a page opens in the tab you're in, Back
 * returns to where you were, and the tab bar stays. Built from SHARED_PAGES, so the list and the
 * stacks can't drift apart. Returns an array because a navigator needs its screens as direct
 * children; the param list of each tab's stack extends `SharedPagesParamList`.
 */
function sharedPages(navigator: { Screen: unknown }) {
  // Each stack has its own param list, so the shared screens are registered through this loose type.
  const Stack = navigator as { Screen: React.ComponentType<Record<string, unknown>> };
  return SHARED_PAGES.map((name) => (
    <Stack.Screen key={name} name={name} component={SHARED_SCREENS[name].component} options={SHARED_SCREENS[name].options} />
  ));
}

/** Home's bell: Notifications leaves the tab bar and opens in Home's stack, with the unread count in its name. */
function HomeBell() {
  const navigation = useNavigation<NavigationProp<HomeStackParamList>>();
  const { data: unread = 0 } = useUnreadCount();
  return <BellButton unread={unread} onPress={() => navigation.navigate("Notifications")} />;
}

function HomeNavigator() {
  return (
    <HomeStack.Navigator screenOptions={stackScreenOptions} screenLayout={screenLayout}>
      <HomeStack.Screen
        name="HomeMain"
        component={HomeScreen}
        options={{ title: "Home", headerTransparent: true, headerRight: () => <HomeBell /> }}
      />
      <HomeStack.Screen name="Notifications" component={NotificationsScreen} options={{ title: "Notifications" }} />
      {sharedPages(HomeStack)}
    </HomeStack.Navigator>
  );
}

function TeamNavigator() {
  return (
    <TeamStack.Navigator screenOptions={stackScreenOptions} screenLayout={screenLayout}>
      <TeamStack.Screen name="TeamsList" component={TeamsListScreen} options={{ title: "Team" }} />
      <TeamStack.Screen name="YourTeams" component={YourTeamsScreen} options={{ title: "Your Teams", ...sheetOptions }} />
      {sharedPages(TeamStack)}
    </TeamStack.Navigator>
  );
}

function PlayNavigator() {
  return (
    <PlayStack.Navigator screenOptions={stackScreenOptions} screenLayout={screenLayout}>
      <PlayStack.Screen name="PlayHome" component={PlayScreen} options={{ title: "Play" }} />
      <PlayStack.Screen name="LookingForMatchList" component={LookingForMatchListScreen} options={{ title: "Availability" }} />
      <PlayStack.Screen name="Challenges" component={ChallengesScreen} options={{ title: "Challenges" }} />
      {sharedPages(PlayStack)}
    </PlayStack.Navigator>
  );
}

function ProfileNavigator() {
  return (
    <ProfileStack.Navigator screenOptions={stackScreenOptions} screenLayout={screenLayout}>
      <ProfileStack.Screen name="ProfileMain" component={ProfileScreen} options={{ title: "Profile" }} />
      {/* The whole form is taller than the screen, so the sheet opens full height and scrolls. */}
      <ProfileStack.Screen
        name="ProfileEdit"
        component={ProfileEditScreen}
        options={{ title: "Edit profile", ...sheetOptions, sheetAllowedDetents: [1] }}
      />
      <ProfileStack.Screen name="SignInMethods" component={SignInMethodsScreen} options={{ title: "Sign-in methods" }} />
      <ProfileStack.Screen
        name="NotificationSettings"
        component={NotificationSettingsScreen}
        options={{ title: "Notifications" }}
      />
      <ProfileStack.Screen name="DeleteAccount" component={DeleteAccountScreen} options={{ title: "Delete account" }} />
      {sharedPages(ProfileStack)}
    </ProfileStack.Navigator>
  );
}

function MainTabs() {
  const { data: invitations } = useQuery({
    queryKey: queryKeys.invitations,
    queryFn: () => api.getInvitations(),
    refetchInterval: 15000,
  });

  // The Home badge counts what Home's "Needs your action" lists, so only for a Captain.
  const { user } = useAuth();
  const { data: myTeams } = useQuery({ queryKey: queryKeys.myTeams, queryFn: () => api.getMyTeams() });
  const captainTeamCount = teamsCaptainedBy(myTeams ?? [], user?.id).length;
  const { data: actionQueue } = useQuery({
    queryKey: queryKeys.actionQueue,
    queryFn: () => api.getViewerActionQueue(),
    enabled: captainTeamCount > 0,
    refetchInterval: 15000,
  });
  const actionsDue =
    captainTeamCount > 0
      ? presentActions(actionQueue?.items ?? [], { now: new Date(), captainTeamCount }).length
      : 0;

  const pendingCount = invitations?.length ?? 0;

  return (
    <Tab.Navigator
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.bgBase } }}
    >
      <Tab.Screen
        name="Home"
        component={HomeNavigator}
        options={{
          tabBarBadge: badgeText(actionsDue),
          tabBarAccessibilityLabel: tabAccessibilityLabel(
            "Home",
            actionsDue,
            actionsDue === 1 ? "action due" : "actions due",
          ),
        }}
      />
      <Tab.Screen name="Play" component={PlayNavigator} />
      <Tab.Screen
        name="Team"
        component={TeamNavigator}
        options={{
          tabBarBadge: badgeText(pendingCount),
          tabBarAccessibilityLabel: tabAccessibilityLabel(
            "Team",
            pendingCount,
            pendingCount === 1 ? "invitation" : "invitations",
          ),
        }}
      />
      <Tab.Screen name="Profile" component={ProfileNavigator} />
    </Tab.Navigator>
  );
}

/** What comes up by itself: a waiting Promotion first, then "Where do you play?", then the notifications offer. */
function QuietMoments({
  user,
  navigationRef,
}: {
  user: AuthUser;
  navigationRef: NavigationContainerRefWithCurrent<ParamListBase>;
}) {
  // The container hands this to the stack in front, so the sheet opens over the page the Player is on.
  const open = useCallback(() => navigationRef.navigate("WhereYouPlay"), [navigationRef]);
  const question = useWhereYouPlayQuestion(user, open);
  const openOffer = useCallback(() => navigationRef.navigate("PushOffer"), [navigationRef]);
  const offer = usePushOffer(user.id, openOffer);
  React.useEffect(() => forgetWait, []);
  // A Player with no cities is asked for them first, even while the question isn't ready.
  const next = user.cities?.length === 0 ? question : offer;
  return <WaitingPromotion userId={user.id} navigationRef={navigationRef} onNothingWaits={next} />;
}

/** This phone's pushes for the Player who is signed in. */
function PhonePushes({ userId }: { userId: string }) {
  usePhonePushes(userId);
  return null;
}

/** Notes every touch on its way down, and takes none. */
const watchTouch = () => {
  noteTouch();
  return false;
};

function NavigationRoot() {
  const { user, loading } = useAuth();
  const navigationRef = useNavigationContainerRef<ParamListBase>();
  const openWaitingPush = useOpenedPushes(user?.id ?? null, navigationRef);
  const openWaitingTeam = useTeamLinks(user, navigationRef);
  const onReady = () => {
    openWaitingPush();
    openWaitingTeam();
  };
  useClearIcon(!loading && !user);

  if (loading) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
          backgroundColor: colors.bgBase,
        }}
      >
        <ActivityIndicator size="large" color={colors.primaryContainer} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }} onStartShouldSetResponderCapture={watchTouch}>
      <NavigationContainer ref={navigationRef} theme={navTheme} onReady={onReady}>
        {user ? (
          <MainTabs />
        ) : (
          <AuthStack.Navigator screenOptions={{ headerShown: false }}>
            <AuthStack.Screen name="Login" component={LoginScreen} />
            <AuthStack.Screen name="Register" component={RegisterScreen} />
            <AuthStack.Screen name="FinishSignIn" component={FinishSignInScreen} />
          </AuthStack.Navigator>
        )}
      </NavigationContainer>
      {/* A new Player is a new start: nothing asked for the last one can play. */}
      {user ? (
        <React.Fragment key={user.id}>
          <QuietMoments user={user} navigationRef={navigationRef} />
          <PhonePushes userId={user.id} />
        </React.Fragment>
      ) : null}
    </View>
  );
}

export default function App() {
  const [fontsLoaded] = useFonts(fontMap);

  const onLayoutRootView = useCallback(async () => {
    if (fontsLoaded) {
      await SplashScreen.hideAsync();
    }
  }, [fontsLoaded]);

  if (!fontsLoaded) {
    return null;
  }

  return (
    <SafeAreaProvider onLayout={onLayoutRootView}>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <StatusBar style="light" />
          <NavigationRoot />
          <PortalHost />
        </AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
