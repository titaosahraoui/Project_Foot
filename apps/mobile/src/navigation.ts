import type { NavigatorScreenParams } from "@react-navigation/native";
import type { MatchChallengeDetail, TeamAvailability } from "@footconnect/shared";

export type AuthStackParamList = {
  Login: undefined;
  Register: undefined;
};

export type TeamsStackParamList = {
  TeamsList: undefined;
  CreateTeam: undefined;
  TeamDetail: { teamId: string };
  Invitations: undefined;
  Leaderboard: { area?: string } | undefined;
};

export type PlayStackParamList = {
  PlayHome: undefined;
  UpcomingMatches: undefined;
  MatchDetail: { matchId: string };
  SubmitScore: { matchId: string };
  DisputeScore: { matchId: string };
  LookingForMatchList: undefined;
  LookingForMatchEditor:
    | {
        teamId?: string;
        editAvailabilityId?: string;
        existingAvailability?: TeamAvailability;
      }
    | undefined;
  RecommendedOpponents: {
    availabilityId: string;
    teamName?: string;
    teamId?: string;
    isExpired?: boolean;
    availability?: TeamAvailability;
  };
  SendChallengeConfirmation: {
    challengerAvailability: TeamAvailability;
    recommendation: import("@footconnect/shared").OpponentRecommendation;
  };
  Challenges: { tab?: "received" | "sent"; teamId?: string } | undefined;
  ChallengeDetail: { challengeId: string };
  ChoosePitch: {
    challengeId: string;
    challenge?: MatchChallengeDetail;
  };
  ChooseGameOption: { challengeId: string; pitchId: string };
  ChooseSlot: { challengeId: string; pitchId: string; gameOptionId: string };
  BookingReview: { challengeId: string; pitchId: string; gameOptionId: string; slotStartAt: string };
  TeamDetail: { teamId: string };
  OutcomeReview: { outcomeId: string; bookingId?: string };
  Leaderboard: { area?: string } | undefined;
};

/** PROTOTYPE (Spec 16): Home gets a stack for the bell's Notifications and Home's sheets. */
export type HomeStackParamList = {
  HomeMain: undefined;
  Notifications: undefined;
  TeamCardSheet: {
    recommendation: import("@footconnect/shared").OpponentRecommendation;
    availability?: TeamAvailability;
  };
  ActionsSheet: undefined;
};

/** Spec 16 tabs: Home, Play, Team, Profile. The Team tab keeps its route name "Teams" in the prototype. */
export type TabParamList = {
  Home: NavigatorScreenParams<HomeStackParamList> | undefined;
  Play: NavigatorScreenParams<PlayStackParamList> | undefined;
  Teams: NavigatorScreenParams<TeamsStackParamList>;
  Profile: undefined;
};
