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
import { Icon, type IconName } from "./src/components/legacy";
import { api } from "./src/lib/api";
import { AuthProvider, useAuth } from "./src/lib/auth-context";
import type { AuthStackParamList, PlayStackParamList, TeamsStackParamList, TabParamList } from "./src/navigation";
import { LoginScreen } from "./src/screens/LoginScreen";
import { RegisterScreen } from "./src/screens/RegisterScreen";
import { HomeScreen } from "./src/screens/HomeScreen";
import { PlayScreen } from "./src/screens/PlayScreen";
import { UpcomingMatchesScreen } from "./src/screens/UpcomingMatchesScreen";
import { MatchDetailScreen } from "./src/screens/MatchDetailScreen";
import { LookingForMatchListScreen } from "./src/screens/LookingForMatchListScreen";
import { LookingForMatchEditorScreen } from "./src/screens/LookingForMatchEditorScreen";
import { RecommendedOpponentsScreen } from "./src/screens/RecommendedOpponentsScreen";
import { SendChallengeConfirmationScreen } from "./src/screens/SendChallengeConfirmationScreen";
import { ChallengeInboxScreen } from "./src/screens/ChallengeInboxScreen";
import { ChallengeOutboxScreen } from "./src/screens/ChallengeOutboxScreen";
import { ChallengeDetailScreen } from "./src/screens/ChallengeDetailScreen";
import { ChoosePitchScreen } from "./src/screens/ChoosePitchScreen";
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
  headerStyle: { backgroundColor: colors.surfaceContainerHigh },
  headerTintColor: colors.onSurface,
  headerTitleStyle: {
    fontFamily: fontFamily.headline,
    fontSize: 18,
    color: colors.onSurface,
  },
  headerShadowVisible: false,
};

function TeamNavigator() {
  return (
    <TeamStack.Navigator screenOptions={stackScreenOptions}>
      <TeamStack.Screen name="TeamsList" component={TeamsListScreen} options={{ title: "Teams" }} />
      <TeamStack.Screen name="CreateTeam" component={CreateTeamScreen} options={{ title: "New Team" }} />
      <TeamStack.Screen name="TeamDetail" component={TeamDetailScreen} options={{ title: "Team Tactical" }} />
      <TeamStack.Screen name="Invitations" component={InvitationsScreen} options={{ title: "Invitations" }} />
      <TeamStack.Screen name="Leaderboard" component={LeaderboardScreen} options={{ title: "Algiers Leaderboard" }} />
    </TeamStack.Navigator>
  );
}

function PlayNavigator() {
  return (
    <PlayStack.Navigator screenOptions={stackScreenOptions}>
      <PlayStack.Screen
        name="PlayHome"
        component={PlayScreen}
        options={{ headerShown: false }}
      />
      <PlayStack.Screen
        name="UpcomingMatches"
        component={UpcomingMatchesScreen}
        options={{ title: "Upcoming Matches" }}
      />
      <PlayStack.Screen
        name="MatchDetail"
        component={MatchDetailScreen}
        options={{ title: "Match Fixture" }}
      />
      <PlayStack.Screen
        name="LookingForMatchList"
        component={LookingForMatchListScreen}
        options={{ title: "Match Availability" }}
      />
      <PlayStack.Screen
        name="LookingForMatchEditor"
        component={LookingForMatchEditorScreen}
        options={{ title: "Set Availability" }}
      />
      <PlayStack.Screen
        name="RecommendedOpponents"
        component={RecommendedOpponentsScreen}
        options={{ title: "Matching Opponents" }}
      />
      <PlayStack.Screen
        name="SendChallengeConfirmation"
        component={SendChallengeConfirmationScreen}
        options={{ title: "Confirm Challenge" }}
      />
      <PlayStack.Screen
        name="ChallengeInbox"
        component={ChallengeInboxScreen}
        options={{ title: "Challenge Inbox" }}
      />
      <PlayStack.Screen
        name="ChallengeOutbox"
        component={ChallengeOutboxScreen}
        options={{ title: "Sent Challenges" }}
      />
      <PlayStack.Screen
        name="ChallengeDetail"
        component={ChallengeDetailScreen}
        options={{ title: "Match Challenge" }}
      />
      <PlayStack.Screen
        name="ChoosePitch"
        component={ChoosePitchScreen}
        options={{ title: "Choose a Pitch" }}
      />
      <PlayStack.Screen
        name="TeamDetail"
        component={TeamDetailScreen as any}
        options={{ title: "Team Tactical" }}
      />
      <PlayStack.Screen
        name="OutcomeReview"
        component={OutcomeReviewScreen}
        options={{ title: "Match Outcome Review" }}
      />
      <PlayStack.Screen
        name="Leaderboard"
        component={LeaderboardScreen}
        options={{ title: "Algiers Leaderboard" }}
      />
    </PlayStack.Navigator>
  );
}

const tabIcon: Record<keyof TabParamList, IconName> = {
  Home: "zap",
  Teams: "users",
  Play: "trophy",
  Notifications: "bell",
  Profile: "user",
};

function MainTabs() {
  const { data: invitations } = useQuery({
    queryKey: ["invitations"],
    queryFn: () => api.getInvitations(),
    refetchInterval: 15000,
  });

  const { data: notificationsData } = useQuery({
    queryKey: ["notifications", "badge"],
    queryFn: () => api.getNotifications({ page: 1, pageSize: 1, unread: true }),
    refetchInterval: 15000,
  });

  const pendingCount = invitations?.length ?? 0;
  const unreadNotificationsCount = notificationsData?.unreadCount ?? 0;

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarStyle: {
          backgroundColor: colors.surfaceContainerLowest,
          borderTopColor: colors.borderSubtle,
          borderTopWidth: 1,
          height: 64,
          paddingBottom: 10,
          paddingTop: 8,
        },
        tabBarActiveTintColor: colors.primaryContainer,
        tabBarInactiveTintColor: colors.onSurfaceVariant,
        tabBarLabelStyle: {
          fontFamily: fontFamily.headline,
          fontSize: 10,
          letterSpacing: 0.5,
        },
        tabBarIcon: ({ color, size }) => {
          const iconName = tabIcon[route.name] ?? "zap";
          return <Icon name={iconName} size={size} color={color} />;
        },
      })}
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen
        name="Teams"
        component={TeamNavigator}
        options={{
          tabBarBadge: pendingCount > 0 ? pendingCount : undefined,
          tabBarBadgeStyle: {
            backgroundColor: colors.primaryContainer,
            color: colors.onPrimary,
            fontSize: 10,
            fontFamily: fontFamily.headline,
          },
        }}
      />
      <Tab.Screen name="Play" component={PlayNavigator} />
      <Tab.Screen
        name="Notifications"
        component={NotificationsScreen}
        options={{
          tabBarBadge:
            unreadNotificationsCount > 0
              ? unreadNotificationsCount > 99
                ? "99+"
                : unreadNotificationsCount
              : undefined,
          tabBarBadgeStyle: {
            backgroundColor: colors.primaryContainer,
            color: colors.onPrimary,
            fontSize: 10,
            fontFamily: fontFamily.headline,
          },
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
