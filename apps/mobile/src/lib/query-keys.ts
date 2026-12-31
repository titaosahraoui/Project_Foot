import type { City, MatchFormat } from "@footconnect/shared";

/**
 * Every query key in the app. Each key keeps today's literal as its prefix, so screens that
 * have not moved to this file yet still invalidate the same queries. A key for one page of a
 * list ends with the request's parameters, so two page sizes never share a cache entry, and
 * invalidating the shorter key still refreshes every page.
 */
export const queryKeys = {
  myTeams: ["myTeams"] as const,
  /** The signed-in Player's profile. */
  me: (userId: string) => ["me", userId] as const,
  /** The cities a Player can choose now. */
  openCities: ["openCities"] as const,
  /** Whether Google and Apple are on, per platform. */
  signInMethods: ["signInMethods"] as const,
  /** The Sign-in methods the signed-in Player has. */
  mySignInMethods: ["mySignInMethods"] as const,
  invitations: ["invitations"] as const,
  /** Every notifications query: the list and the badge. "Mark all as read" invalidates it. */
  notifications: ["notifications"] as const,
  notificationsList: ["notifications", "list"] as const,
  notificationsBadge: ["notifications", "badge"] as const,
  /** The Player's push switches, and where push is on. */
  pushSettings: ["pushSettings"] as const,
  /** Whether the phone allows notifications. */
  pushPermission: ["pushPermission"] as const,
  /** This phone's registration for the Player's pushes. */
  pushRegistration: (userId: string) => ["pushRegistration", userId] as const,
  /** What the Player answered to the notifications offer, kept on the phone. */
  pushOffer: (userId: string) => ["pushOffer", userId] as const,
  actionQueue: ["viewer-action-queue"] as const,
  myMatches: (state?: "upcoming" | "past", params?: { pageSize: number }): readonly unknown[] => {
    if (state === undefined) return ["my-matches"] as const;
    if (params === undefined) return ["my-matches", state] as const;
    return ["my-matches", state, params] as const;
  },
  match: (id: string) => ["match", id] as const,
  /** Every match page, after something changes what the viewer may see. */
  allMatches: ["match"] as const,
  /** The viewer's view of a match's scores: what they submitted, the agreed score, the result. */
  matchResult: (id: string) => ["match-result-status", id] as const,
  matchLineups: (id: string) => ["match-lineups", id] as const,
  /** A Team's Replies for a match; without a Team, both. */
  matchReplies: (id: string, teamId?: string): readonly unknown[] =>
    teamId === undefined ? (["match-replies", id] as const) : (["match-replies", id, teamId] as const),
  /** The mutation that sets a Reply to a match. */
  setReply: (matchId: string) => ["set-reply", matchId] as const,
  booking: (id: string) => ["booking", id] as const,
  myAvailability: ["myAvailability"] as const,
  recommendations: (
    availabilityId: string,
    params?: { page: number; pageSize: number },
  ): readonly unknown[] =>
    params === undefined
      ? (["recommendations", availabilityId] as const)
      : (["recommendations", availabilityId, params] as const),
  /** A city's Leaderboard. */
  leaderboard: (city: City, params?: { pageSize: number }): readonly unknown[] =>
    params === undefined ? (["leaderboard", city] as const) : (["leaderboard", city, params] as const),
  teamRatingHistory: (teamId: string, params?: { pageSize: number }): readonly unknown[] =>
    params === undefined
      ? (["teamRatingHistory", teamId] as const)
      : (["teamRatingHistory", teamId, params] as const),
  teamReliability: (teamId: string) => ["teamReliability", teamId] as const,
  /** A Team's Elo, record and Rank among the ranked Teams of its home city. */
  teamRating: (teamId: string) => ["teamRating", teamId] as const,
  /** A Player's own Elo and Division, or how far through Placement they are. */
  playerRating: (userId: string) => ["playerRating", userId] as const,
  /** The Player's waiting Promotion or first Division. */
  waitingPromotion: (userId: string) => ["waitingPromotion", userId] as const,
  /** A Booking outcome, for a Captain to review. */
  teamOutcome: (id: string) => ["team-outcome", id] as const,
  team: (id: string) => ["team", id] as const,
  /** A Team's link, for its Captain. */
  teamLink: (teamId: string) => ["teamLink", teamId] as const,
  /** A Team's default lineup for each format. */
  teamLineups: (teamId: string) => ["teamLineups", teamId] as const,
  /** Every window's opponents, after something changes who can be challenged. */
  allRecommendations: ["recommendations"] as const,
  myBookings: ["my-bookings"] as const,
  challenge: (id: string) => ["challenge", id] as const,
  challengeBookings: (id: string) => ["challenge-bookings", id] as const,
  /** Pitches for a challenge; without params, every challenge's list. */
  pitchesForChallenge: (params?: { format: MatchFormat; lat: number; lng: number; radiusKm: number }): readonly unknown[] =>
    params === undefined ? (["pitches-for-challenge"] as const) : (["pitches-for-challenge", params] as const),
  /** A Pitch with its Game Options. */
  pitch: (id: string) => ["pitch-detail", id] as const,
  pitchSlots: (pitchId: string, params?: { from: string; to: string; gameOptionId: string }): readonly unknown[] =>
    params === undefined
      ? (["pitch-slots-for-challenge", pitchId] as const)
      : (["pitch-slots-for-challenge", pitchId, params] as const),
  /** Play's tournaments: they follow from the Player's cities and Teams. Without both, every list. */
  tournaments: (viewer?: { cities: readonly City[]; teamIds: readonly string[] }): readonly unknown[] =>
    viewer === undefined ? (["tournaments"] as const) : (["tournaments", viewer] as const),
  tournament: (id: string) => ["tournament", id] as const,
  /** What a Team already has on a tournament's days, before its Captain asks. */
  tournamentEntryCheck: (id: string, teamId: string) => ["tournament-entry-check", id, teamId] as const,
  /** Every Team that asked, for the Host. */
  tournamentEntries: (id: string) => ["tournament-entries", id] as const,
  /** Whether the Player can host a tournament, and the one they host. */
  tournamentHosting: ["tournament-hosting"] as const,
  /** A tournament while its Pitch Owner and its Host agree on it. */
  tournamentProposal: (id: string) => ["tournament-proposal", id] as const,
  /** Every Pitch with a Game Option in this Format, for a Host to choose from. */
  pitchesToHost: (format: MatchFormat) => ["pitches-to-host", format] as const,
  /** The tournaments a Team has won. */
  tournamentsWon: (teamId: string) => ["tournaments-won", teamId] as const,
  challengeInbox: (teamId?: string, params?: { page: number; pageSize: number }): readonly unknown[] =>
    params === undefined ? (["challengeInbox"] as const) : (["challengeInbox", teamId ?? "all", params] as const),
  challengeOutbox: (teamId?: string, params?: { page: number; pageSize: number }): readonly unknown[] =>
    params === undefined ? (["challengeOutbox"] as const) : (["challengeOutbox", teamId ?? "all", params] as const),
};
