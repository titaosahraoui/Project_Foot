/**
 * The pages every tab's stack registers, so a link opens the page in the tab you're in and Back
 * returns to where you were. The Match page opens its score sheets, so they come with it.
 * Home's links (Find an opponent, a window's opponents, the Team card, Create a Team, Invitations)
 * are here too, so they open in Home's stack. The Lineup's pick sheet opens from the Team tab
 * and from the Team page. A tournament opens from Play
 * and from its winner's Team page, and a proposal from Play and from the Inbox, so the Host's pages come with them. A Team link opens Join a Team over whichever tab is in front. The ladder opens from Profile and from the Leaderboard.
 * "Where do you play?" and the notifications offer open by themselves, over whichever tab is in front. `App.tsx` registers these names on each tab's stack;
 * a test keeps the list honest.
 */
export const SHARED_PAGES = [
  "UpcomingMatches",
  "MatchDetail",
  "SubmitScore",
  "DisputeScore",
  "ChallengeDetail",
  "TeamDetail",
  "Leaderboard",
  "ChoosePitch",
  "ChooseGameOption",
  "ChooseSlot",
  "BookingReview",
  "OutcomeReview",
  "TeamCard",
  "RecommendedOpponents",
  "LookingForMatchEditor",
  "CreateTeam",
  "Invitations",
  "JoinTeam",
  "LineupPick",
  "DivisionLadder",
  "WhereYouPlay",
  "PushOffer",
  "Tournament",
  "EnterTournament",
  "HostTournament",
  "HostPitch",
  "TournamentProposal",
  "OpenEntries",
  "EditTournament",
  "TournamentReason",
] as const;

export type SharedPage = (typeof SHARED_PAGES)[number];
