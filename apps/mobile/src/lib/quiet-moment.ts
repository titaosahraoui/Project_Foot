import type {
  AuthStackParamList,
  HomeStackParamList,
  PlayStackParamList,
  ProfileStackParamList,
  TeamsStackParamList,
} from "../navigation";

/**
 * When something may appear by itself over the app: a Promotion (Spec 18), "Where do you play?"
 * (Spec 19) or the notifications offer (Spec 21). This is the one place that decides. No React and no
 * navigation calls.
 */

/** Only a `page` can be quiet. */
export type PageKind = "page" | "form" | "sheet" | "booking" | "signIn";

type RouteName = keyof (AuthStackParamList &
  HomeStackParamList &
  PlayStackParamList &
  TeamsStackParamList &
  ProfileStackParamList);

/** Every page of the app. The type makes the compiler ask for a new page's kind. */
const PAGE_KINDS: Record<RouteName, PageKind> = {
  Login: "signIn",
  Register: "signIn",
  FinishSignIn: "signIn",

  HomeMain: "page",
  Notifications: "page",
  PlayHome: "page",
  LookingForMatchList: "page",
  Challenges: "page",
  TeamsList: "page",
  ProfileMain: "page",
  UpcomingMatches: "page",
  MatchDetail: "page",
  ChallengeDetail: "page",
  TeamDetail: "page",
  Leaderboard: "page",
  RecommendedOpponents: "page",
  Invitations: "page",
  Tournament: "page",
  TournamentProposal: "page",

  LookingForMatchEditor: "form",
  CreateTeam: "form",
  JoinTeam: "form",
  DeleteAccount: "form",
  SignInMethods: "form",
  NotificationSettings: "form",
  HostTournament: "form",
  OpenEntries: "form",
  EditTournament: "form",

  YourTeams: "sheet",
  ProfileEdit: "sheet",
  SubmitScore: "sheet",
  DisputeScore: "sheet",
  OutcomeReview: "sheet",
  TeamCard: "sheet",
  LineupPick: "sheet",
  DivisionLadder: "sheet",
  WhereYouPlay: "sheet",
  PushOffer: "sheet",
  EnterTournament: "sheet",
  HostPitch: "sheet",
  TournamentReason: "sheet",

  ChoosePitch: "booking",
  ChooseGameOption: "booking",
  ChooseSlot: "booking",
  BookingReview: "booking",
};

/** The kind of a page, or null for a name that isn't one, such as a tab still opening its first page. */
export function pageKind(route: string | undefined): PageKind | null {
  if (route === undefined || !Object.hasOwn(PAGE_KINDS, route)) return null;
  return PAGE_KINDS[route as RouteName];
}

/** Whether a push or a link the Player tapped may open its page now. "Where do you play?" stays until it's answered. */
export function canOpenOver(route: string | undefined): boolean {
  const kind = pageKind(route);
  return kind !== null && kind !== "signIn" && route !== "WhereYouPlay";
}

/** The Booking review is a sheet too, though its kind is `booking`. */
export const isSheet = (route: string | undefined) => pageKind(route) === "sheet" || route === "BookingReview";

/** How long a page takes to slide in, or a sheet to slide away. */
export const SETTLE_MS = 600;
/** How long after arriving the Player is taken to be reading. */
export const READING_AFTER_MS = 3_000;

export interface Moment {
  /** The page in front. */
  route: string | undefined;
  /** The app itself is in front, not in the background or behind the phone's own panels. */
  appActive: boolean;
  /** A dialog, a sheet or unsaved changes on the page (`useOccupied`). */
  occupied: boolean;
  /** When the Player opened the app, came back to it or arrived on the page, in milliseconds. */
  arrivedAt: number;
  /** When the Player last touched the screen, or null. */
  touchedAt: number | null;
  now: number;
}

/**
 * Whether the Player has just arrived on a normal page and hasn't started anything there. Once they
 * touch it, or have had time to start reading, it stays unquiet until the next arrival.
 */
export function isQuietMoment({ route, appActive, occupied, arrivedAt, touchedAt, now }: Moment): boolean {
  if (pageKind(route) !== "page" || !appActive || occupied) return false;
  if (touchedAt !== null && touchedAt >= arrivedAt) return false;
  const since = now - arrivedAt;
  return since >= SETTLE_MS && since < READING_AFTER_MS;
}
