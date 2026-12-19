/**
 * The pages every tab's stack registers, so a link opens the page in the tab you're in and Back
 * returns to where you were. The Match page opens its score sheets, so they come with it.
 * `App.tsx` registers these names on each tab's stack; a test keeps the list honest.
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
] as const;

export type SharedPage = (typeof SHARED_PAGES)[number];
