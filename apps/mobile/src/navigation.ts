import type { NavigatorScreenParams } from "@react-navigation/native";
import type { City, FormatCode, MatchChallengeDetail, MatchFormat, OpponentRecommendation, TeamAvailability } from "@footconnect/shared";
import type { DivisionStanding } from "./lib/division-standing";
import type { PendingSignIn } from "./lib/external-sign-in";

/**
 * What the Lineup's pick sheet hands back to the page that opened it: the Player chosen for a
 * position, or null to clear it. `at` tells one choice from the next.
 */
export type LineupPickResult = {
  teamId: string;
  format: FormatCode;
  positionCode: string;
  userId: string | null;
  at: number;
};

/** The Pitch a Host chose, for the Format they chose it for. */
export type HostPitchPick = { id: string; name: string; address: string; format: MatchFormat };

export type AuthStackParamList = {
  Login: undefined;
  Register: undefined;
  /** What a Google or Apple sign-in still needs: a name, or the way into the account with that address. */
  FinishSignIn: { pending: PendingSignIn };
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
  TeamDetail: { teamId: string; pick?: LineupPickResult };
  Leaderboard: { area?: string } | undefined;
  ChoosePitch: {
    challengeId: string;
    challenge?: MatchChallengeDetail;
  };
  ChooseGameOption: { challengeId: string; pitchId: string };
  ChooseSlot: { challengeId: string; pitchId: string; gameOptionId: string };
  BookingReview: { challengeId: string; pitchId: string; gameOptionId: string; slotStartAt: string };
  OutcomeReview: { outcomeId: string; bookingId?: string };
  /**
   * The Team card sheet: another Team at a glance, why it fits your window, and Send challenge.
   * `yourLevel` is your side of the gap, from the page of recommendations that opened it
   * (`yourLevelFrom`): null with nothing to compare.
   */
  TeamCard: { recommendation: OpponentRecommendation; window: TeamAvailability; yourLevel: number | null };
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
  /** Join a Team: type a Team code, or with the `code` of a Team link, see its Team at once. */
  JoinTeam: { code: string } | undefined;
  /**
   * The Lineup's pick sheet: every Player's card for one position. It hands the choice back to the
   * page whose route key is `sourceKey`, as that page's `pick` param.
   */
  LineupPick: {
    teamId: string;
    format: FormatCode;
    positionCode: string;
    /** The Lineup being edited, as [position code, user id] pairs. */
    draft: [string, string][];
    sourceKey: string;
  };
  /** The ladder: a sheet with the six Divisions, from Profile for you and from Your standing for your Team. */
  DivisionLadder: { standing: DivisionStanding };
  /** "Where do you play?": a sheet that comes up by itself for a Player with no cities. */
  WhereYouPlay: undefined;
  /** "Know when they answer": a sheet that offers notifications by itself, after an action that starts a wait. */
  PushOffer: undefined;
  Tournament: { tournamentId: string };
  /** Ask to enter: a sheet with every date the Team could play, and its clashes. */
  EnterTournament: { tournamentId: string };
  /** Host a tournament: the form a Captain sends to a Pitch Owner. `pick` comes back from the Pitch sheet. */
  HostTournament: { pick?: HostPitchPick } | undefined;
  /** The Pitches a Host can ask for, by city. It hands the choice back to the page whose route key is `sourceKey`. */
  HostPitch: { format: MatchFormat; cities: City[]; chosenId?: string; sourceKey: string };
  /** A Player's tournament until entries open: the proposal, then the Pitch Owner's offer. Once open it has the same id. */
  TournamentProposal: { proposalId: string };
  /** The Entry Fee, prize and closing date, to take the offer the Host was looking at (`respondBy`). */
  OpenEntries: { proposalId: string; respondBy: string };
  EditTournament: { tournamentId: string };
  /** The Host's reason to remove a Team, or without an Entry, to cancel the tournament. */
  TournamentReason: { tournamentId: string; entryId?: string };
};

export type HomeStackParamList = SharedPagesParamList & {
  HomeMain: undefined;
  /** Opens from the bell in Home's top bar, and pushes onto Home's stack. */
  Notifications: undefined;
};

export type TeamsStackParamList = SharedPagesParamList & {
  /** The Team tab. `teamId` is the Team chosen in Your Teams; `pick` comes back from the pick sheet. */
  TeamsList: { teamId?: string; pick?: LineupPickResult } | undefined;
  /** Your Teams: a sheet listing your Teams, Invitations and New Team. */
  YourTeams: { sourceKey: string; shownTeamId?: string };
};

export type PlayStackParamList = SharedPagesParamList & {
  PlayHome: undefined;
  LookingForMatchList: undefined;
  Challenges: { tab?: "received" | "sent"; teamId?: string } | undefined;
};

export type ProfileStackParamList = SharedPagesParamList & {
  /** The Player card. `savedAt` comes back from the edit sheet and shows "Profile saved". */
  ProfileMain: { savedAt?: number } | undefined;
  /** Edit profile, a form sheet. `focusCities` comes from "Choose your cities". */
  ProfileEdit: { focusCities?: boolean } | undefined;
  /** The Player's Sign-in methods, with Add and Remove. */
  SignInMethods: undefined;
  /** Whether this phone gets notifications, and the switches. */
  NotificationSettings: undefined;
  /** Deletes the Player's own account, after asking who takes over their Teams. */
  DeleteAccount: undefined;
};

export type TabParamList = {
  Home: NavigatorScreenParams<HomeStackParamList> | undefined;
  Play: NavigatorScreenParams<PlayStackParamList> | undefined;
  Team: NavigatorScreenParams<TeamsStackParamList> | undefined;
  Profile: NavigatorScreenParams<ProfileStackParamList> | undefined;
};
