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
import type { AuthStackParamList, HomeStackParamList, PlayStackParamList, TeamsStackParamList, TabParamList } from "./src/navigation";
import {
  ActionsSheet,
  BoardBar,
  CapsuleGlassBar,
  FLOATING_BAR_GAP,
  FLOATING_BAR_HEIGHT,
  HubBar,
  TeamCardSheet,
  useShellVariant,
  VariantProvider,
} from "./src/components/prototype-shell";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TeamTabScreen, TeamVariantProvider } from "./src/components/prototype-team";
import { LoginScreen } from "./src/screens/LoginScreen";
import { RegisterScreen } from "./src/screens/RegisterScreen";
import { HomeScreen } from "./src/screens/HomeScreen";
import { PlayScreen } from "./src/screens/PlayScreen";
import { UpcomingMatchesScreen } from "./src/screens/UpcomingMatchesScreen";
import { MatchDetailScreen } from "./src/screens/MatchDetailScreen";
import { SubmitScoreScreen } from "./src/screens/SubmitScoreScreen";
import { DisputeScoreScreen } from "./src/screens/DisputeScoreScreen";
import { LookingForMatchListScreen } from "./src/screens/LookingForMatchListScreen";
import { LookingForMatchEditorScreen } from "./src/screens/LookingForMatchEditorScreen";
import { RecommendedOpponentsScreen } from "./src/screens/RecommendedOpponentsScreen";
import { SendChallengeConfirmationScreen } from "./src/screens/SendChallengeConfirmationScreen";
import { ChallengesScreen } from "./src/screens/ChallengesScreen";
import { ChallengeDetailScreen } from "./src/screens/ChallengeDetailScreen";
import { BookingReviewScreen } from "./src/screens/BookingReviewScreen";
import { ChooseGameOptionScreen } from "./src/screens/ChooseGameOptionScreen";
import { ChoosePitchScreen } from "./src/screens/ChoosePitchScreen";
import { ChooseSlotScreen } from "./src/screens/ChooseSlotScreen";
import { ProfileScreen } from "./src/screens/ProfileScreen";
import { TeamsListScreen } from "./src/screens/TeamsListScreen";
import { CreateTeamScreen } from "./src/screens/CreateTeamScreen";
import { TeamDetailScreen } from "./src/screens/TeamDetailScreen";
import { InvitationsScreen } from "./src/screens/InvitationsScreen";
import { OutcomeReviewScreen } from "./src/screens/OutcomeReviewScreen";
import { LeaderboardScreen } from "./src/screens/LeaderboardScreen";
import { NotificationsScreen } from "./src/screens/NotificationsScreen";

// The app has one theme. RNR's components use dark: classes, so force dark before the first render.
Uniwind.setTheme("dark");

SplashScreen.preventAutoHideAsync().catch(() => undefined);

const queryClient = new QueryClient();
const AuthStack = createNativeStackNavigator<AuthStackParamList>();
const TeamStack = createNativeStackNavigator<TeamsStackParamList>();
const PlayStack = createNativeStackNavigator<PlayStackParamList>();
const HomeStack = createNativeStackNavigator<HomeStackParamList>();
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
      <TeamStack.Screen name="Leaderboard" component={LeaderboardScreen} options={{ title: "Leaderboard" }} />
    </TeamStack.Navigator>
  );
}

function PlayNavigator() {
  return (
    <PlayStack.Navigator screenOptions={stackScreenOptions}>
      <PlayStack.Screen
        name="PlayHome"
        component={PlayScreen}
        options={{ title: "Play", headerShown: false }}
      />
      <PlayStack.Screen
        name="UpcomingMatches"
        component={UpcomingMatchesScreen}
        options={{ title: "Matches" }}
      />
      <PlayStack.Screen
        name="MatchDetail"
        component={MatchDetailScreen}
        options={{ title: "Match" }}
      />
      <PlayStack.Screen
        name="SubmitScore"
        component={SubmitScoreScreen}
        options={{
          title: "Submit the score",
          presentation: "formSheet",
          sheetAllowedDetents: "fitToContents",
          sheetGrabberVisible: true,
          headerShown: false,
        }}
      />
      <PlayStack.Screen
        name="DisputeScore"
        component={DisputeScoreScreen}
        options={{
          title: "Dispute the score",
          presentation: "formSheet",
          sheetAllowedDetents: "fitToContents",
          sheetGrabberVisible: true,
          headerShown: false,
        }}
      />
      <PlayStack.Screen
        name="LookingForMatchList"
        component={LookingForMatchListScreen}
        options={{ title: "Availability" }}
      />
      <PlayStack.Screen
        name="LookingForMatchEditor"
        component={LookingForMatchEditorScreen}
        options={{ title: "New window" }}
      />
      <PlayStack.Screen
        name="RecommendedOpponents"
        component={RecommendedOpponentsScreen}
        options={{ title: "Opponents" }}
      />
      <PlayStack.Screen
        name="SendChallengeConfirmation"
        component={SendChallengeConfirmationScreen}
        options={{ title: "Send challenge" }}
      />
      <PlayStack.Screen
        name="Challenges"
        component={ChallengesScreen}
        options={{ title: "Challenges" }}
      />
      <PlayStack.Screen
        name="ChallengeDetail"
        component={ChallengeDetailScreen}
        options={{ title: "Challenge" }}
      />
      <PlayStack.Screen
        name="ChoosePitch"
        component={ChoosePitchScreen}
        options={{ title: "Book a Pitch" }}
      />
      <PlayStack.Screen
        name="ChooseGameOption"
        component={ChooseGameOptionScreen}
        options={{ title: "Book a Pitch" }}
      />
      <PlayStack.Screen
        name="ChooseSlot"
        component={ChooseSlotScreen}
        options={{ title: "Book a Pitch" }}
      />
      <PlayStack.Screen
        name="BookingReview"
        component={BookingReviewScreen}
        options={{
          title: "Book a Pitch",
          presentation: "formSheet",
          sheetAllowedDetents: "fitToContents",
          sheetGrabberVisible: true,
          headerShown: false,
        }}
      />
      <PlayStack.Screen
        name="TeamDetail"
        component={TeamDetailScreen as any}
        options={{ title: "Team" }}
      />
      <PlayStack.Screen
        name="OutcomeReview"
        component={OutcomeReviewScreen}
        options={{ title: "Booking outcome" }}
      />
      <PlayStack.Screen
        name="Leaderboard"
        component={LeaderboardScreen}
        options={{ title: "Leaderboard" }}
      />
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
    <HomeStack.Navigator screenOptions={stackScreenOptions}>
      <HomeStack.Screen name="HomeMain" component={HomeScreen} options={{ title: "Home", headerShown: false }} />
      <HomeStack.Screen
        name="Notifications"
        component={NotificationsScreen}
        options={{ title: "", contentStyle: { paddingBottom: floatPad, backgroundColor: colors.bgBase } }}
      />
      <HomeStack.Screen name="TeamCardSheet" component={TeamCardSheet} options={{ ...prototypeSheet, title: "Team card" }} />
      <HomeStack.Screen name="ActionsSheet" component={ActionsSheet} options={{ ...prototypeSheet, title: "Needs your action" }} />
    </HomeStack.Navigator>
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
      <Tab.Screen name="Profile" component={ProfileScreen} />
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
          <AuthStack.Screen name="Login" component={LoginScreen} />
          <AuthStack.Screen name="Register" component={RegisterScreen} />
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
              <StatusBar style="light" />
              <NavigationRoot />
              <PortalHost />
            </TeamVariantProvider>
          </VariantProvider>
        </AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
