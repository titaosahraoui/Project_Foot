import "./global.css";

import { useCallback } from "react";
import { ActivityIndicator, View } from "react-native";
import { PortalHost } from "@rn-primitives/portal";
import { Uniwind } from "uniwind";
import { StatusBar } from "expo-status-bar";
import { NavigationContainer, type Theme as NavTheme } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import * as SplashScreen from "expo-splash-screen";

import { colors } from "@footconnect/ui";
import { fontMap } from "./src/theme/fonts";
import { CircleUser, House, Trophy, Users, type LucideIcon } from "lucide-react-native";
import { Icon } from "@/components/ui/icon";
import { FONT } from "./src/theme/font-names";
import { badgeText, tabAccessibilityLabel } from "./src/lib/tab-badge";
import { queryKeys } from "./src/lib/query-keys";
import { presentActions } from "./src/lib/home-actions";
import { teamsCaptainedBy } from "./src/lib/team-summary";
import { api } from "./src/lib/api";
import { AuthProvider, useAuth } from "./src/lib/auth-context";
import type { AuthStackParamList, HomeStackParamList, PlayStackParamList, ProfileStackParamList, TeamsStackParamList, TabParamList } from "./src/navigation";
import {
  ActionsSheet,
  BoardBar,
  CapsuleGlassBar,
  FLOATING_BAR_GAP,
  FLOATING_BAR_HEIGHT,
  HubBar,
  useShellVariant,
  VariantProvider,
} from "./src/components/prototype-shell";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TeamTabScreen, TeamVariantProvider } from "./src/components/prototype-team";
import {
  PlayVariantProvider,
  PrototypeChallenge,
  PrototypeMatch,
  PrototypePlay,
  PrototypeScoreSheet,
  TeamCardSendSheet,
} from "./src/components/prototype-play";
import {
  ProfileEditSheet,
  PrototypeBookingReview,
  PrototypeChooseGameOption,
  PrototypeChoosePitch,
  PrototypeChooseSlot,
  PrototypeLeaderboard,
  PrototypeLogin,
  PrototypeNotifications,
  PrototypeProfile,
  PrototypeRegister,
  RestVariantProvider,
} from "./src/components/prototype-rest";
import { HomeScreen } from "./src/screens/HomeScreen";
import { UpcomingMatchesScreen } from "./src/screens/UpcomingMatchesScreen";
import { DisputeScoreScreen } from "./src/screens/DisputeScoreScreen";
import { LookingForMatchListScreen } from "./src/screens/LookingForMatchListScreen";
import { LookingForMatchEditorScreen } from "./src/screens/LookingForMatchEditorScreen";
import { RecommendedOpponentsScreen } from "./src/screens/RecommendedOpponentsScreen";
import { SendChallengeConfirmationScreen } from "./src/screens/SendChallengeConfirmationScreen";
import { ChallengesScreen } from "./src/screens/ChallengesScreen";
import { TeamsListScreen } from "./src/screens/TeamsListScreen";
import { CreateTeamScreen } from "./src/screens/CreateTeamScreen";
import { TeamDetailScreen } from "./src/screens/TeamDetailScreen";
import { InvitationsScreen } from "./src/screens/InvitationsScreen";
import { OutcomeReviewScreen } from "./src/screens/OutcomeReviewScreen";

// The app has one theme. RNR's components use dark: classes, so force dark before the first render.
Uniwind.setTheme("dark");

SplashScreen.preventAutoHideAsync().catch(() => undefined);

const queryClient = new QueryClient();
const AuthStack = createNativeStackNavigator<AuthStackParamList>();
const TeamStack = createNativeStackNavigator<TeamsStackParamList>();
const PlayStack = createNativeStackNavigator<PlayStackParamList>();
const HomeStack = createNativeStackNavigator<HomeStackParamList>();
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
  headerStyle: { backgroundColor: colors.bgBase },
  headerTintColor: colors.textPrimary,
  headerTitleStyle: { fontFamily: FONT.sansSemibold, fontSize: 17 },
  headerShadowVisible: false,
  headerBackButtonDisplayMode: "minimal",
} as const;

function TeamNavigator() {
  return (
    <TeamStack.Navigator screenOptions={stackScreenOptions}>
      {/* PROTOTYPE (Spec 16, Team tab Lineup): the tab opens on the Lineup; "0" in its switcher shows today's list. */}
      <TeamStack.Screen name="TeamsList" component={TeamTabScreen} options={{ title: "Team", headerShown: false }} />
      <TeamStack.Screen name="CreateTeam" component={CreateTeamScreen} options={{ title: "New Team" }} />
      <TeamStack.Screen name="TeamDetail" component={TeamDetailScreen} options={{ title: "Team" }} />
      <TeamStack.Screen name="Invitations" component={InvitationsScreen} options={{ title: "Invitations" }} />
      <TeamStack.Screen name="Leaderboard" component={PrototypeLeaderboard} options={{ title: "Leaderboard" }} />
    </TeamStack.Navigator>
  );
}

/**
 * PROTOTYPE (#205): the loop's pages, registered in Play's stack and in Home's, so a page opens in
 * the tab you're in. The Match page, the Challenge page and the score sheet follow the switcher.
 */
function loopScreens(Stack: typeof PlayStack | typeof HomeStack) {
  const S = Stack as typeof PlayStack;
  return (
    <>
      <S.Screen name="UpcomingMatches" component={UpcomingMatchesScreen} options={{ title: "Matches" }} />
      <S.Screen name="MatchDetail" component={PrototypeMatch} options={{ title: "Match" }} />
      <S.Screen name="SubmitScore" component={PrototypeScoreSheet} options={{ ...prototypeSheet, title: "Submit the score" }} />
      <S.Screen
        name="DisputeScore"
        component={DisputeScoreScreen}
        options={{ title: "Dispute the score", presentation: "formSheet", sheetAllowedDetents: "fitToContents", sheetGrabberVisible: true, headerShown: false }}
      />
      <S.Screen name="LookingForMatchList" component={LookingForMatchListScreen} options={{ title: "Availability" }} />
      <S.Screen name="LookingForMatchEditor" component={LookingForMatchEditorScreen} options={{ title: "New window" }} />
      <S.Screen name="RecommendedOpponents" component={RecommendedOpponentsScreen} options={{ title: "Opponents" }} />
      <S.Screen name="SendChallengeConfirmation" component={SendChallengeConfirmationScreen} options={{ title: "Send challenge" }} />
      <S.Screen name="TeamCard" component={TeamCardSendSheet} options={{ ...prototypeSheet, title: "Team card" }} />
      <S.Screen name="Challenges" component={ChallengesScreen} options={{ title: "Challenges" }} />
      <S.Screen name="ChallengeDetail" component={PrototypeChallenge} options={{ title: "Challenge" }} />
      {/* PROTOTYPE (#207): the Booking flow, Notifications and the Leaderboard follow their switchers. */}
      <S.Screen name="ChoosePitch" component={PrototypeChoosePitch} options={{ title: "Book a Pitch" }} />
      <S.Screen name="ChooseGameOption" component={PrototypeChooseGameOption} options={{ title: "Book a Pitch" }} />
      <S.Screen name="ChooseSlot" component={PrototypeChooseSlot} options={{ title: "Book a Pitch" }} />
      <S.Screen name="BookingReview" component={PrototypeBookingReview} options={{ ...prototypeSheet, title: "Book a Pitch" }} />
      <S.Screen name="TeamDetail" component={TeamDetailScreen as any} options={{ title: "Team" }} />
      <S.Screen name="OutcomeReview" component={OutcomeReviewScreen} options={{ title: "Booking outcome" }} />
      <S.Screen name="Leaderboard" component={PrototypeLeaderboard} options={{ title: "Leaderboard" }} />
    </>
  );
}

function PlayNavigator() {
  return (
    <PlayStack.Navigator screenOptions={stackScreenOptions}>
      <PlayStack.Screen name="PlayHome" component={PrototypePlay} options={{ title: "Play", headerShown: false }} />
      {loopScreens(PlayStack)}
    </PlayStack.Navigator>
  );
}

const tabIcon: Record<keyof TabParamList, LucideIcon> = {
  Home: House,
  Play: Trophy,
  Teams: Users,
  Profile: CircleUser,
};

const prototypeSheet = {
  presentation: "formSheet",
  sheetAllowedDetents: "fitToContents",
  sheetGrabberVisible: true,
  headerShown: false,
  contentStyle: { backgroundColor: colors.surfacePanel },
} as const;

/** PROTOTYPE (Spec 16): Home's stack holds the bell's Notifications and Home's two sheets. */
function HomeNavigator() {
  const { variant } = useShellVariant();
  const insets = useSafeAreaInsets();
  const floatPad = variant === "A" ? FLOATING_BAR_HEIGHT + FLOATING_BAR_GAP + insets.bottom : 0;
  return (
    // Home's scene runs under the floating bar, so Home's pushed pages pad for it themselves.
    <HomeStack.Navigator screenOptions={{ ...stackScreenOptions, contentStyle: { paddingBottom: floatPad, backgroundColor: colors.bgBase } }}>
      <HomeStack.Screen name="HomeMain" component={HomeScreen} options={{ title: "Home", headerShown: false, contentStyle: { backgroundColor: colors.bgBase } }} />
      <HomeStack.Screen
        name="Notifications"
        component={PrototypeNotifications}
        options={{ title: "", contentStyle: { paddingBottom: floatPad, backgroundColor: colors.bgBase } }}
      />
      <HomeStack.Screen name="ActionsSheet" component={ActionsSheet} options={{ ...prototypeSheet, title: "Needs your action" }} />
      {loopScreens(HomeStack)}
    </HomeStack.Navigator>
  );
}

/** PROTOTYPE (#207): Profile's stack, for its edit sheet and the pages it opens. */
function ProfileNavigator() {
  return (
    <ProfileStack.Navigator screenOptions={stackScreenOptions}>
      <ProfileStack.Screen name="ProfileMain" component={PrototypeProfile} options={{ title: "Profile", headerShown: false }} />
      <ProfileStack.Screen name="ProfileEdit" component={ProfileEditSheet} options={{ ...prototypeSheet, title: "Edit profile" }} />
      <ProfileStack.Screen name="TeamDetail" component={TeamDetailScreen as any} options={{ title: "Team" }} />
      <ProfileStack.Screen name="Leaderboard" component={PrototypeLeaderboard} options={{ title: "Leaderboard" }} />
    </ProfileStack.Navigator>
  );
}

const tabBadgeStyle = {
  backgroundColor: colors.brand,
  color: colors.textOnLime,
  fontFamily: FONT.sansSemibold,
  fontSize: 11,
};

function MainTabs() {
  const { data: invitations } = useQuery({
    queryKey: queryKeys.invitations,
    queryFn: () => api.getInvitations(),
    refetchInterval: 15000,
  });

  const { data: notificationsData } = useQuery({
    queryKey: queryKeys.notificationsBadge,
    queryFn: () => api.getNotifications({ page: 1, pageSize: 1, unread: true }),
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
  // Prototype: the unread count moved to Home's bell; the query stays so the bell shares its cache.
  void notificationsData;

  // PROTOTYPE (Spec 16): the switcher picks the tab bar. "0" keeps Spec 15's stock bar.
  const { variant } = useShellVariant();
  const insets = useSafeAreaInsets();
  const TabBar =
    variant === "A" ? CapsuleGlassBar : variant === "B" ? HubBar : variant === "C" ? BoardBar : undefined;
  // A's bar floats over the screen. Home scrolls under it; every other tab ends above it.
  const floatScene =
    variant === "A" ? { paddingBottom: FLOATING_BAR_HEIGHT + FLOATING_BAR_GAP + insets.bottom } : undefined;

  return (
    <View style={{ flex: 1 }}>
    <Tab.Navigator
      tabBar={TabBar ? (props) => <TabBar {...props} /> : undefined}
      screenOptions={({ route }) => ({
        headerShown: false,
        sceneStyle: route.name === "Home" ? undefined : floatScene,
        // The navigator sizes the bar like the system tab bar: 49 pt plus the home indicator's safe
        // area. Its labels are 10 pt, in Inter Medium from the navigation theme, and "Notifications"
        // fits a fifth of a 360 pt screen at that size. Like the system tab bar, labels don't grow
        // with text size; at the largest sizes, a long press shows the label in the large content
        // viewer. Never shrink-to-fit: on a 3x iPhone it can drop text to 4 pt
        // (react/react-native#52642), and Expo web doesn't show it.
        tabBarStyle: {
          backgroundColor: colors.bgBase,
          borderTopColor: colors.borderSubtle,
          borderTopWidth: 1,
        },
        tabBarAllowFontScaling: false,
        tabBarActiveTintColor: colors.brand,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarIcon: ({ color, size }) => (
          <Icon as={tabIcon[route.name]} aria-hidden color={color} size={size} />
        ),
        tabBarBadgeStyle: tabBadgeStyle,
      })}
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
        name="Teams"
        component={TeamNavigator}
        options={{
          title: "Team",
          tabBarBadge: badgeText(pendingCount),
          tabBarAccessibilityLabel: tabAccessibilityLabel("Team", pendingCount, "invitations"),
        }}
      />
      <Tab.Screen name="Profile" component={ProfileNavigator} />
    </Tab.Navigator>
    {/* PROTOTYPE: the shell stays on Stadium (chosen in #201); the Team tab has its own switcher. */}
    </View>
  );
}

function NavigationRoot() {
  const { user, loading } = useAuth();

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
    <NavigationContainer theme={navTheme}>
      {user ? (
        <MainTabs />
      ) : (
        <AuthStack.Navigator screenOptions={{ headerShown: false }}>
          <AuthStack.Screen name="Login" component={PrototypeLogin} />
          <AuthStack.Screen name="Register" component={PrototypeRegister} />
        </AuthStack.Navigator>
      )}
    </NavigationContainer>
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
          <VariantProvider>
            <TeamVariantProvider>
              <PlayVariantProvider>
                <RestVariantProvider>
                  <StatusBar style="light" />
                  <NavigationRoot />
                  <PortalHost />
                </RestVariantProvider>
              </PlayVariantProvider>
            </TeamVariantProvider>
          </VariantProvider>
        </AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
