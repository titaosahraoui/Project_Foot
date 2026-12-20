import type { NavigatorScreenParams } from "@react-navigation/native";
import type { MatchChallengeDetail, OpponentRecommendation, TeamAvailability } from "@footconnect/shared";

export type AuthStackParamList = {
  Login: undefined;
  Register: undefined;
};

/**
 * The pages every tab's stack registers (`SHARED_PAGES`), so a link opens the page in the tab
 * you're in. The Booking flow's Slot step and the sheets are part of it.
 */
export type SharedPagesParamList = {
  UpcomingMatches: undefined;
  MatchDetail: { matchId: string };
  SubmitScore: { matchId: string };
  DisputeScore: { matchId: string };
  ChallengeDetail: { challengeId: string };
  TeamDetail: { teamId: string };
  Leaderboard: { area?: string } | undefined;
  ChoosePitch: {
    challengeId: string;
    challenge?: MatchChallengeDetail;
  };
  ChooseGameOption: { challengeId: string; pitchId: string };
  ChooseSlot: { challengeId: string; pitchId: string; gameOptionId: string };
  BookingReview: { challengeId: string; pitchId: string; gameOptionId: string; slotStartAt: string };
  OutcomeReview: { outcomeId: string; bookingId?: string };
  /** The Team card sheet: another Team at a glance, why it fits your window, and Send challenge. */
  TeamCard: { recommendation: OpponentRecommendation; window: TeamAvailability };
  RecommendedOpponents: {
    availabilityId: string;
    teamName?: string;
    teamId?: string;
    isExpired?: boolean;
    availability?: TeamAvailability;
  };
  LookingForMatchEditor:
    | {
        teamId?: string;
        editAvailabilityId?: string;
        existingAvailability?: TeamAvailability;
      }
    | undefined;
  CreateTeam: undefined;
  Invitations: undefined;
};

export type HomeStackParamList = SharedPagesParamList & {
  HomeMain: undefined;
  /** Opens from the bell in Home's top bar, and pushes onto Home's stack. */
  Notifications: undefined;
};

export type TeamsStackParamList = SharedPagesParamList & {
  TeamsList: undefined;
};

export type PlayStackParamList = SharedPagesParamList & {
  PlayHome: undefined;
  LookingForMatchList: undefined;
  Challenges: { tab?: "received" | "sent"; teamId?: string } | undefined;
};

export type ProfileStackParamList = SharedPagesParamList & {
  ProfileMain: undefined;
};

export type TabParamList = {
  Home: NavigatorScreenParams<HomeStackParamList> | undefined;
  Play: NavigatorScreenParams<PlayStackParamList> | undefined;
  Team: NavigatorScreenParams<TeamsStackParamList> | undefined;
  Profile: NavigatorScreenParams<ProfileStackParamList> | undefined;
};
