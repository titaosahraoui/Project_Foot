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
import { fontMap, fontFamily } from "./src/theme/fonts";
import { Bell, CircleUser, House, Trophy, Users, type LucideIcon } from "lucide-react-native";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { FONT } from "./src/theme/font-names";
import { badgeText, tabAccessibilityLabel } from "./src/lib/tab-badge";
import { queryKeys } from "./src/lib/query-keys";
import { presentActions } from "./src/lib/home-actions";
import { teamsCaptainedBy } from "./src/lib/team-summary";
import { api } from "./src/lib/api";
import { AuthProvider, useAuth } from "./src/lib/auth-context";
import type { AuthStackParamList, PlayStackParamList, TeamsStackParamList, TabParamList } from "./src/navigation";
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
    regular: { fontFamily: fontFamily.body, fontWeight: "400" },
    medium: { fontFamily: fontFamily.bodyMedium, fontWeight: "500" },
    bold: { fontFamily: fontFamily.headline, fontWeight: "700" },
    heavy: { fontFamily: fontFamily.display, fontWeight: "800" },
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
      <TeamStack.Screen name="TeamsList" component={TeamsListScreen} options={{ title: "Teams" }} />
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
  Teams: Users,
  Play: Trophy,
  Notifications: Bell,
  Profile: CircleUser,
};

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
  const unreadNotificationsCount = notificationsData?.unreadCount ?? 0;

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        // "auto" lets the bar grow with its labels instead of the navigator's fixed 49 pt;
        // the navigator still adds the safe area below.
        tabBarStyle: {
          height: "auto",
          paddingTop: 6,
          backgroundColor: colors.bgBase,
          borderTopColor: colors.borderSubtle,
          borderTopWidth: 1,
        },
        tabBarItemStyle: { paddingBottom: 6 },
        tabBarActiveTintColor: colors.brand,
        tabBarInactiveTintColor: colors.textMuted,
        // Labels never clip: one line, shrinking to fit, and they stop growing at 1.3x text size.
        // The negative margin reaches into the tab button's own padding, so "Notifications"
        // fits whole on a 390 pt screen.
        tabBarLabel: ({ color, children }) => (
          <View className="-mx-1 items-center self-stretch">
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              maxFontSizeMultiplier={1.3}
              className="font-sans-medium text-xs"
              style={{ color }}
            >
              {children}
            </Text>
          </View>
        ),
        tabBarIcon: ({ color, size }) => (
          <Icon as={tabIcon[route.name]} aria-hidden color={color} size={size} />
        ),
        tabBarBadgeStyle: tabBadgeStyle,
      })}
    >
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{
          tabBarBadge: badgeText(actionsDue),
          tabBarAccessibilityLabel: tabAccessibilityLabel(
            "Home",
            actionsDue,
            actionsDue === 1 ? "action due" : "actions due",
          ),
        }}
      />
      <Tab.Screen
        name="Teams"
        component={TeamNavigator}
        options={{
          tabBarBadge: badgeText(pendingCount),
          tabBarAccessibilityLabel: tabAccessibilityLabel("Teams", pendingCount, "invitations"),
        }}
      />
      <Tab.Screen name="Play" component={PlayNavigator} />
      <Tab.Screen
        name="Notifications"
        component={NotificationsScreen}
        options={{
          tabBarBadge: badgeText(unreadNotificationsCount),
          tabBarAccessibilityLabel: tabAccessibilityLabel(
            "Notifications",
            unreadNotificationsCount,
            "unread",
          ),
        }}
      />
      <Tab.Screen name="Profile" component={ProfileScreen} />
    </Tab.Navigator>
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
          <StatusBar style="light" />
          <NavigationRoot />
          <PortalHost />
        </AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
