import type {
  AddPasswordDto,
  AdminBookingOutcomeDispute,
  AdminMatchResultDispute,
  AppleSignInDto,
  AuthResponse,
  AuthUser,
  ChangePasswordDto,
  ConnectAppleDto,
  ConnectGoogleDto,
  CreatePitchOwnerDto,
  CreatePitchOwnerResponse,
  PitchOwnerListResponse,
  ResetPitchOwnerPasswordResponse,
  AvailableSlot,
  AvailableSlotQuery,
  BookingDetailDto,
  BookingDto,
  BookingOutcomeReport,
  BookingTeamOutcome,
  CancelBookingInput,
  ClientSurface,
  ConfirmBookingInput,
  CreateBookingInput,
  CreateMatchChallengeInput,
  CreateGameOptionInput,
  CreatePitchBlockInput,
  CreatePitchBlockResponse,
  CreatePitchInput,
  CreateTeamAvailabilityInput,
  CreateTeamInput,
  DeclineBookingInput,
  DisputeBookingOutcomeInput,
  DisputeMatchResultInput,
  FormatCode,
  GoogleSignInDto,
  HealthStatus,
  Invitation,
  InviteInput,
  LeaderboardQuery,
  ListBookingsInput,
  ListMatchesQuery,
  ListNotificationsQuery,
  LoginInput,
  MatchChallengeDetail,
  MatchChallengesQuery,
  MatchDetail,
  MatchLineupSnapshot,
  MatchLineupsResponse,
  MatchTeamReplies,
  SetMatchReplyInput,
  MatchResultDispute,
  OpenCitiesResponse,
  MatchResultViewerState,
  MarkAllNotificationsReadResult,
  NotificationDto,
  PaginatedBookings,
  PaginatedLeaderboard,
  PaginatedMatchChallenges,
  PaginatedMatches,
  PaginatedNotifications,
  PaginatedRatingHistory,
  MarkMatchesSeenInput,
  PlayerRatingSummary,
  PlayerSeenMatches,
  PushSettings,
  RegisterPushDeviceDto,
  RemovePushDeviceDto,
  UpdatePushSwitchesDto,
  WaitingPromotion,
  PaginatedRecommendations,
  PaginationQuery,
  GameOption,
  Pitch,
  PitchAvailabilityRule,
  PitchBlock,
  PitchDetail,
  PitchQuery,
  PutMatchLineupInput,
  RegisterInput,
  ReplaceMatchLineupInput,
  ReportBookingOutcomeInput,
  ResolveDisputeInput,
  ResolveMatchResultDisputeInput,
  ScheduledMatchSummary,
  SetPitchAvailabilityRulesInput,
  SetTeamLineupInput,
  MySignInMethods,
  SignInMethod,
  SignInMethodsResponse,
  SignInNonceResponse,
  SubmitMatchLineupInput,
  SubmitMatchResultInput,
  TeamAvailability,
  TeamDetail,
  TeamLineup,
  TeamLink,
  TeamLinkPreview,
  TeamRatingSummary,
  TeamReliabilitySummary,
  UpdateBookingPaymentStatusInput,
  CheckExtendWeeklyBookingInput,
  CheckWeeklyBookingInput,
  CreateDirectBookingInput,
  CreateWeeklyBookingInput,
  DirectBooking,
  EndingWeeklyBookings,
  ExtendWeeklyBookingInput,
  Insights,
  InsightsBookingsInput,
  InsightsQuery,
  ListDirectBookingsInput,
  PaginatedDirectBookings,
  PaginatedInsightsBookings,
  UpdateDirectBookingInput,
  UpdateDirectBookingPaymentInput,
  UpdateWeeklyBookingInput,
  WeeklyBooking,
  WeeklyBookingCheck,
  CancelTournamentInput,
  CheckTournamentScheduleInput,
  ConfirmTournamentOfferInput,
  DeclineTournamentProposalInput,
  HostedTournament,
  MoveTournamentMatchInput,
  OfferTournamentInput,
  PlayerTournament,
  PlayerTournaments,
  ProposeTournamentInput,
  ProposeTournamentScheduleInput,
  PublishTournamentInput,
  RefuseTournamentProposalInput,
  RemoveTournamentEntryInput,
  ReportTournamentNoShowInput,
  Tournament,
  TournamentEntry,
  TournamentEntryCheck,
  TournamentHosting,
  TournamentProposal,
  TournamentSchedule,
  TournamentScoreInput,
  TournamentWon,
  UpdateEntryFeePaymentInput,
  UpdateTournamentInput,
  UpdateTournamentPricePaymentInput,
  WithdrawTournamentEntryInput,
  TransferCaptainInput,
  UpdateGameOptionInput,
  UpdatePitchInput,
  DeleteAccountInput,
  UpdateProfileInput,
  UpdateTeamAvailabilityInput,
  UpdateTeamInput,
  ViewerActionQueueResponse,
  OwnerActionsResponse,
} from "@footconnect/shared";

export interface ApiClientOptions {
  /** Base URL of the API, e.g. http://localhost:4000 */
  baseUrl: string;
  /** Optional token provider for the Authorization header. */
  getToken?: () => string | null | undefined | Promise<string | null | undefined>;
  /** Keep the same object across token rotations, replace it on account changes. */
  getSession?: () => {
    token: string;
    renew: (rejectedToken: string) => Promise<void>;
  } | null;
  /**
   * Which FootConnect app this client belongs to. Sent on sign-in, registration and
   * refresh; the API refuses accounts whose Role does not belong on this app.
   */
  surface: ClientSurface;
}

/** "?page=…&from=…" for a Booking or Direct Booking list query, or "" when nothing is set. */
function insightsQueryString({ startDay, endDay, pitchId, unpaid, page, pageSize }: InsightsBookingsInput): string {
  const params = new URLSearchParams({ startDay, endDay });
  if (pitchId) params.set("pitchId", pitchId);
  if (unpaid) params.set("unpaid", "true");
  if (page) params.set("page", String(page));
  if (pageSize) params.set("pageSize", String(pageSize));
  return `?${params}`;
}

function bookingsQueryString(
  query?: Omit<ListBookingsInput, "status"> & { status?: string },
): string {
  const params = new URLSearchParams();
  for (const key of [
    "page",
    "pageSize",
    "limit",
    "role",
    "status",
    "pitchId",
    "challengeId",
    "teamId",
    "from",
    "to",
  ] as const) {
    const value = query?.[key];
    if (value !== undefined && value !== "") params.set(key, String(value));
  }
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

/** Error thrown for non-2xx API responses. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly body?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export interface ApiClient {
  request<T>(path: string, init?: RequestInit): Promise<T>;
  get<T>(path: string): Promise<T>;
  post<T>(path: string, data?: unknown): Promise<T>;
  put<T>(path: string, data?: unknown): Promise<T>;
  patch<T>(path: string, data?: unknown): Promise<T>;
  delete<T>(path: string): Promise<T>;

  // Health
  health(): Promise<HealthStatus>;

  // Auth
  register(input: RegisterInput): Promise<AuthResponse>;
  login(input: LoginInput): Promise<AuthResponse>;
  refresh(refreshToken?: string): Promise<AuthResponse>;
  /** Which of Google and Apple are on, per platform. */
  getSignInMethods(): Promise<SignInMethodsResponse>;
  /** The nonce to pass to Google or Apple. It signs in once. */
  createSignInNonce(): Promise<SignInNonceResponse>;
  signInWithGoogle(input: GoogleSignInDto): Promise<AuthResponse>;
  signInWithApple(input: AppleSignInDto): Promise<AuthResponse>;
  /** With the phone's push address, the account's pushes also stop there. */
  logout(refreshToken?: string, pushToken?: string): Promise<void>;
  /** Replace the password. Signs out the account's other sessions; the calling session stays signed in. */
  changePassword(input: ChangePasswordDto): Promise<AuthUser>;
  /** The Sign-in methods the signed-in Player's account has. The other calls answer with what it has then. */
  getMySignInMethods(): Promise<MySignInMethods>;
  connectGoogle(input: ConnectGoogleDto): Promise<MySignInMethods>;
  connectApple(input: ConnectAppleDto): Promise<MySignInMethods>;
  addPassword(input: AddPasswordDto): Promise<MySignInMethods>;
  /** Signs out the account's other sessions. Refused for the last method. */
  removeSignInMethod(method: SignInMethod): Promise<MySignInMethods>;

  // Users
  getMyProfile(): Promise<AuthUser>;
  updateMyProfile(input: UpdateProfileInput): Promise<AuthUser>;
  /** Delete the Player's own account for good. Every session ends, this one included. */
  deleteMyAccount(input: DeleteAccountInput): Promise<void>;

  // Cities
  /** The cities Players and Teams can choose now. The rest are coming soon. */
  getOpenCities(): Promise<OpenCitiesResponse>;

  // Teams
  createTeam(input: CreateTeamInput): Promise<TeamDetail>;
  getMyTeams(): Promise<TeamDetail[]>;
  getTeam(teamId: string): Promise<TeamDetail>;
  updateTeam(teamId: string, input: UpdateTeamInput): Promise<TeamDetail>;
  transferTeamCaptain(teamId: string, input: TransferCaptainInput): Promise<TeamDetail>;
  archiveTeam(teamId: string): Promise<TeamDetail>;
  reactivateTeam(teamId: string): Promise<TeamDetail>;
  getTeamLineups(teamId: string): Promise<TeamLineup[]>;
  setTeamLineup(
    teamId: string,
    format: FormatCode,
    input: SetTeamLineupInput,
  ): Promise<TeamLineup>;
  inviteToTeam(teamId: string, input: InviteInput): Promise<void>;
  /** For the Captain. Null when the Team has no link, or it has expired. */
  getTeamLink(teamId: string): Promise<TeamLink | null>;
  /** Returns the Team's link, made now if it has none. */
  createTeamLink(teamId: string): Promise<TeamLink>;
  /** Replaces the Team's link. The old one stops working at once. */
  resetTeamLink(teamId: string): Promise<TeamLink>;
  /** The Team a Team code belongs to. Joins nothing. */
  lookUpTeamCode(code: string): Promise<TeamLinkPreview>;
  joinTeam(code: string): Promise<TeamDetail>;
  getInvitations(): Promise<Invitation[]>;
  acceptInvitation(invitationId: string): Promise<TeamDetail>;
  declineInvitation(invitationId: string): Promise<void>;
  removeTeamMember(teamId: string, userId: string): Promise<void>;
  leaveTeam(teamId: string, userId: string): Promise<void>;

  // Pitches
  getPitches(query?: PitchQuery): Promise<Pitch[]>;
  getMyPitches(): Promise<Pitch[]>;
  getPitch(id: string): Promise<PitchDetail>;
  createPitch(input: CreatePitchInput): Promise<PitchDetail>;
  updatePitch(id: string, input: UpdatePitchInput): Promise<PitchDetail>;
  getPitchAvailabilityRules(pitchId: string): Promise<PitchAvailabilityRule[]>;
  setPitchAvailabilityRules(
    pitchId: string,
    input: SetPitchAvailabilityRulesInput,
  ): Promise<PitchAvailabilityRule[]>;
  createPitchBlock(pitchId: string, input: CreatePitchBlockInput): Promise<CreatePitchBlockResponse>;
  cancelPitchBlock(pitchId: string, blockId: string): Promise<void>;
  getAvailableSlots(pitchId: string, query: AvailableSlotQuery): Promise<AvailableSlot[]>;
  getPitchGameOptions(pitchId: string): Promise<GameOption[]>;
  createPitchGameOption(pitchId: string, input: CreateGameOptionInput): Promise<GameOption>;
  updatePitchGameOption(
    pitchId: string,
    optionId: string,
    input: UpdateGameOptionInput,
  ): Promise<GameOption>;

  // Matchmaking
  createAvailability(input: CreateTeamAvailabilityInput): Promise<TeamAvailability>;
  getMyAvailability(): Promise<TeamAvailability[]>;
  getAvailability(id: string): Promise<TeamAvailability>;
  updateAvailability(
    id: string,
    input: UpdateTeamAvailabilityInput,
  ): Promise<TeamAvailability>;
  cancelAvailability(id: string): Promise<TeamAvailability>;
  getRecommendations(
    availabilityId: string,
    query?: PaginationQuery,
  ): Promise<PaginatedRecommendations>;

  // Match Challenges (Milestone 07)
  createChallenge(
    input: CreateMatchChallengeInput,
    idempotencyKey?: string,
  ): Promise<MatchChallengeDetail>;
  getChallengeInbox(
    query?: MatchChallengesQuery,
  ): Promise<PaginatedMatchChallenges>;
  getInboxChallenges(
    query?: MatchChallengesQuery,
  ): Promise<PaginatedMatchChallenges>;
  getChallengeOutbox(
    query?: MatchChallengesQuery,
  ): Promise<PaginatedMatchChallenges>;
  getOutboxChallenges(
    query?: MatchChallengesQuery,
  ): Promise<PaginatedMatchChallenges>;
  getChallenge(id: string): Promise<MatchChallengeDetail>;
  acceptChallenge(
    id: string,
    idempotencyKey?: string,
  ): Promise<MatchChallengeDetail>;
  declineChallenge(
    id: string,
    idempotencyKey?: string,
  ): Promise<MatchChallengeDetail>;
  cancelChallenge(
    id: string,
    idempotencyKey?: string,
  ): Promise<MatchChallengeDetail>;

  // Bookings (Milestone 08)
  createBooking(
    input: CreateBookingInput,
    idempotencyKey: string,
  ): Promise<BookingDto>;
  getMyBookings(
    query?: ListBookingsInput,
  ): Promise<PaginatedBookings>;
  getOwnerBookings(
    query?: ListBookingsInput,
  ): Promise<PaginatedBookings>;
  getBooking(id: string): Promise<BookingDetailDto>;
  confirmBooking(
    id: string,
    idempotencyKey: string,
    input?: ConfirmBookingInput,
  ): Promise<BookingDto>;
  declineBooking(
    id: string,
    idempotencyKey: string,
    input?: DeclineBookingInput,
  ): Promise<BookingDto>;
  cancelBooking(
    id: string,
    input?: CancelBookingInput,
    idempotencyKey?: string,
  ): Promise<BookingDto>;
  updateBookingPaymentStatus(
    id: string,
    input: UpdateBookingPaymentStatusInput,
  ): Promise<BookingDto>;

  // Direct Bookings, for the Pitch's owner only
  createDirectBooking(input: CreateDirectBookingInput, idempotencyKey: string): Promise<DirectBooking>;
  getDirectBookings(query: ListDirectBookingsInput): Promise<PaginatedDirectBookings>;
  getDirectBooking(id: string): Promise<DirectBooking>;
  updateDirectBooking(id: string, input: UpdateDirectBookingInput): Promise<DirectBooking>;
  cancelDirectBooking(id: string): Promise<DirectBooking>;
  markDirectBookingDidNotCome(id: string): Promise<DirectBooking>;
  updateDirectBookingPayment(id: string, input: UpdateDirectBookingPaymentInput): Promise<DirectBooking>;

  // Weekly Bookings, whose dates are Direct Bookings. A check lists every date before saving.
  checkWeeklyBooking(input: CheckWeeklyBookingInput): Promise<WeeklyBookingCheck>;
  createWeeklyBooking(input: CreateWeeklyBookingInput, idempotencyKey: string): Promise<WeeklyBooking>;
  getWeeklyBooking(id: string): Promise<WeeklyBooking>;
  /** Those with three dates or fewer left. */
  getEndingWeeklyBookings(): Promise<EndingWeeklyBookings>;
  /** One date and the following ones. */
  updateWeeklyBooking(id: string, input: UpdateWeeklyBookingInput): Promise<WeeklyBooking>;
  checkExtendWeeklyBooking(id: string, input: CheckExtendWeeklyBookingInput): Promise<WeeklyBookingCheck>;
  extendWeeklyBooking(id: string, input: ExtendWeeklyBookingInput, idempotencyKey: string): Promise<WeeklyBooking>;
  stopWeeklyBooking(id: string, idempotencyKey: string): Promise<WeeklyBooking>;

  // Tournaments, for the Pitch Owner. A Player who hosts one updates it, draws, cancels, and does
  // everything with its Entries. Both schedule calls list every match, and save nothing.
  proposeTournamentSchedule(input: ProposeTournamentScheduleInput): Promise<TournamentSchedule>;
  checkTournamentSchedule(input: CheckTournamentScheduleInput): Promise<TournamentSchedule>;
  publishTournament(input: PublishTournamentInput, idempotencyKey: string): Promise<Tournament>;
  /** The newest first. */
  listHostedTournaments(): Promise<HostedTournament[]>;
  getTournament(id: string): Promise<Tournament>;
  updateTournament(id: string, input: UpdateTournamentInput): Promise<Tournament>;
  cancelTournament(id: string, input: CancelTournamentInput, idempotencyKey: string): Promise<Tournament>;
  drawTournament(id: string, idempotencyKey: string): Promise<Tournament>;
  enterTournamentScore(
    id: string,
    tournamentMatchId: string,
    input: TournamentScoreInput,
    idempotencyKey: string,
  ): Promise<Tournament>;
  reportTournamentNoShow(
    id: string,
    tournamentMatchId: string,
    input: ReportTournamentNoShowInput,
    idempotencyKey: string,
  ): Promise<Tournament>;
  moveTournamentMatch(
    id: string,
    tournamentMatchId: string,
    input: MoveTournamentMatchInput,
    idempotencyKey: string,
  ): Promise<Tournament>;
  listTournamentEntries(id: string): Promise<TournamentEntry[]>;
  acceptTournamentEntry(id: string, entryId: string, idempotencyKey: string): Promise<TournamentEntry>;
  declineTournamentEntry(id: string, entryId: string, idempotencyKey: string): Promise<TournamentEntry>;
  removeTournamentEntry(
    id: string,
    entryId: string,
    input: RemoveTournamentEntryInput,
    idempotencyKey: string,
  ): Promise<TournamentEntry>;
  updateEntryFeePayment(id: string, entryId: string, input: UpdateEntryFeePaymentInput): Promise<TournamentEntry>;
  /** What the Player who hosts paid the Pitch Owner. */
  updateTournamentPricePayment(id: string, input: UpdateTournamentPricePaymentInput): Promise<Tournament>;

  // Tournaments, for Players. Any of them can read, and the Captain enters.
  listPlayerTournaments(): Promise<PlayerTournaments>;
  getPlayerTournament(id: string): Promise<PlayerTournament>;
  listTournamentsWon(teamId: string): Promise<TournamentWon[]>;
  checkTournamentEntry(id: string, teamId: string): Promise<TournamentEntryCheck>;
  askToEnterTournament(id: string, teamId: string, idempotencyKey: string): Promise<TournamentEntry>;
  withdrawTournamentEntry(
    id: string,
    entryId: string,
    input: WithdrawTournamentEntryInput,
    idempotencyKey: string,
  ): Promise<TournamentEntry>;

  // A Player's tournament until entries open. Each command returns the proposal, and once confirmed
  // it is a tournament with the same id.
  getTournamentHosting(): Promise<TournamentHosting>;
  proposeTournament(input: ProposeTournamentInput, idempotencyKey: string): Promise<TournamentProposal>;
  getTournamentProposal(id: string): Promise<TournamentProposal>;
  /** For the Host: takes the offer, or refuses it, which also takes back a proposal without one. */
  confirmTournamentOffer(
    id: string,
    input: ConfirmTournamentOfferInput,
    idempotencyKey: string,
  ): Promise<TournamentProposal>;
  refuseTournamentProposal(
    id: string,
    input: RefuseTournamentProposalInput,
    idempotencyKey: string,
  ): Promise<TournamentProposal>;
  /** For the Pitch Owner: what waits for them or for the Host, the most urgent first. */
  listTournamentProposals(): Promise<TournamentProposal[]>;
  declineTournamentProposal(
    id: string,
    input: DeclineTournamentProposalInput,
    idempotencyKey: string,
  ): Promise<TournamentProposal>;
  offerTournament(id: string, input: OfferTournamentInput, idempotencyKey: string): Promise<TournamentProposal>;
  withdrawTournamentOffer(id: string, idempotencyKey: string): Promise<TournamentProposal>;

  // What an owner's Pitches bring in, and the Bookings behind it
  getInsights(query: InsightsQuery): Promise<Insights>;
  getInsightsBookings(query: InsightsBookingsInput): Promise<PaginatedInsightsBookings>;

  listBookings(
    query?: ListBookingsInput,
  ): Promise<PaginatedBookings>;

  // Matches (Milestone 09)
  getMyMatches(query?: ListMatchesQuery): Promise<PaginatedMatches>;
  getOwnerMatches(query?: ListMatchesQuery): Promise<PaginatedMatches>;
  getMatch(id: string): Promise<MatchDetail>;
  getMatchByBooking(bookingId: string): Promise<ScheduledMatchSummary | MatchDetail>;
  getMatchLineups(id: string): Promise<MatchLineupsResponse>;
  /** Your own Team's Replies for a match. */
  getMatchReplies(id: string, teamId: string): Promise<MatchTeamReplies>;
  /** Sets your own Reply, or as Captain one of your Players'. Returns the Team's Replies. */
  setMatchReply(
    id: string,
    teamId: string,
    userId: string,
    input: SetMatchReplyInput,
  ): Promise<MatchTeamReplies>;
  putMatchLineup(
    id: string,
    teamId: string,
    input: PutMatchLineupInput,
  ): Promise<MatchLineupSnapshot>;
  submitMatchLineup(
    id: string,
    teamId: string,
    input: SubmitMatchLineupInput,
  ): Promise<MatchLineupSnapshot>;
  replaceMatchLineup(
    id: string,
    teamId: string,
    input: ReplaceMatchLineupInput,
  ): Promise<MatchLineupSnapshot>;

  // Reputation & Outcomes (Milestone 10)
  reportBookingOutcome(
    bookingId: string,
    input: ReportBookingOutcomeInput,
    idempotencyKey?: string,
  ): Promise<BookingOutcomeReport>;
  getBookingOutcomeReport(bookingId: string): Promise<BookingOutcomeReport | null>;
  acceptTeamOutcome(teamOutcomeId: string): Promise<BookingTeamOutcome>;
  disputeTeamOutcome(
    teamOutcomeId: string,
    input: DisputeBookingOutcomeInput,
  ): Promise<BookingTeamOutcome>;
  getTeamOutcome(teamOutcomeId: string): Promise<BookingTeamOutcome>;
  getTeamReliability(teamId: string): Promise<TeamReliabilitySummary>;
  getViewerActionQueue(): Promise<ViewerActionQueueResponse>;
  getOwnerActions(): Promise<OwnerActionsResponse>;
  createPitchOwner(input: CreatePitchOwnerDto): Promise<CreatePitchOwnerResponse>;
  listPitchOwners(): Promise<PitchOwnerListResponse>;
  /** Issue a new temporary password, shown once. Signs the owner out everywhere. */
  resetPitchOwnerPassword(pitchOwnerId: string): Promise<ResetPitchOwnerPasswordResponse>;
  getAdminBookingOutcomeDisputes(status?: string): Promise<AdminBookingOutcomeDispute[]>;
  resolveAdminBookingOutcomeDispute(
    disputeId: string,
    input: ResolveDisputeInput,
  ): Promise<AdminBookingOutcomeDispute>;

  // Result Consensus & Verification (Milestone 11)
  submitMatchResult(
    matchId: string,
    input: SubmitMatchResultInput,
    idempotencyKey?: string,
  ): Promise<MatchResultViewerState>;
  getMatchResultStatus(matchId: string): Promise<MatchResultViewerState>;
  disputeMatchResult(
    matchId: string,
    input: DisputeMatchResultInput,
  ): Promise<MatchResultDispute>;
  getAdminMatchResultDisputes(status?: string): Promise<AdminMatchResultDispute[]>;
  resolveAdminMatchResultDispute(
    disputeId: string,
    input: ResolveMatchResultDisputeInput,
  ): Promise<AdminMatchResultDispute>;

  // Ratings & Leaderboard (Milestone 12)
  getTeamRating(teamId: string): Promise<TeamRatingSummary>;
  getTeamRatingHistory(
    teamId: string,
    query?: PaginationQuery,
  ): Promise<PaginatedRatingHistory>;
  getLeaderboard(query?: LeaderboardQuery): Promise<PaginatedLeaderboard>;
  getPlayerRating(userId: string): Promise<PlayerRatingSummary>;
  /** The signed-in Player's waiting Promotion or first Division, if there is one. */
  getMyPromotion(): Promise<WaitingPromotion>;
  /** Marks the signed-in Player's matches as seen, up to and including `matchNumber`. */
  markMyMatchesSeen(matchNumber: number): Promise<PlayerSeenMatches>;

  // Notifications (Milestone 13)
  getNotifications(query?: ListNotificationsQuery): Promise<PaginatedNotifications>;
  markNotificationRead(id: string): Promise<NotificationDto>;
  markAllNotificationsRead(): Promise<MarkAllNotificationsReadResult>;
  /** This phone receives the Player's pushes. Send it every time the app opens signed in. */
  registerPushDevice(input: RegisterPushDeviceDto): Promise<void>;
  removePushDevice(token: string): Promise<void>;
  /** The Player's three switches, and the platforms push is on for. */
  getPushSettings(): Promise<PushSettings>;
  updatePushSwitches(input: UpdatePushSwitchesDto): Promise<PushSettings>;
}


/**
 * Creates a typed REST client shared by the desktop and mobile apps.
 * Relies on the global `fetch` (Node 22+, browsers, React Native).
 */
export function createApiClient(options: ApiClientOptions): ApiClient {
  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const session = options.getSession?.();
    const token = session?.token ?? (await options.getToken?.());
    const headers = new Headers(init.headers);
    headers.set("Content-Type", "application/json");
    if (token) headers.set("Authorization", `Bearer ${token}`);

    const send = () => fetch(`${options.baseUrl}${path}`, { ...init, headers });
    let res = await send();
    if (res.status === 401 && session && token) {
      await session.renew(token);
      // Never replay an earlier Player's command under a different account.
      if (options.getSession?.() === session) {
        headers.set("Authorization", `Bearer ${session.token}`);
        res = await send();
      }
    }
    const text = await res.text();
    const body: unknown = text ? JSON.parse(text) : undefined;

    if (!res.ok) {
      const message =
        typeof body === "object" && body !== null && "message" in body
          ? String((body as { message: unknown }).message)
          : res.statusText;
      throw new ApiError(res.status, message, body);
    }
    return body as T;
  }

  const json = (data?: unknown) => (data === undefined ? undefined : JSON.stringify(data));
  const post = <T>(path: string, data?: unknown) =>
    request<T>(path, { method: "POST", body: json(data) });
  const put = <T>(path: string, data?: unknown) =>
    request<T>(path, { method: "PUT", body: json(data) });
  const patch = <T>(path: string, data?: unknown) =>
    request<T>(path, { method: "PATCH", body: json(data) });

  return {
    request,
    get: <T>(path: string) => request<T>(path),
    post,
    put,
    patch,
    delete: <T>(path: string) => request<T>(path, { method: "DELETE" }),
    health: () => request<HealthStatus>("/health"),
    register: (input) =>
      post<AuthResponse>("/api/v1/auth/register", { ...input, surface: options.surface }),
    login: (input) =>
      post<AuthResponse>("/api/v1/auth/login", { ...input, surface: options.surface }),
    refresh: (refreshToken) =>
      post<AuthResponse>(
        "/api/v1/auth/refresh",
        refreshToken
          ? { refreshToken, surface: options.surface }
          : { surface: options.surface },
      ),
    getSignInMethods: () => request<SignInMethodsResponse>("/api/v1/auth/methods"),
    createSignInNonce: () => post<SignInNonceResponse>("/api/v1/auth/nonce"),
    signInWithGoogle: (input) => post<AuthResponse>("/api/v1/auth/google", input),
    signInWithApple: (input) => post<AuthResponse>("/api/v1/auth/apple", input),
    logout: async (refreshToken, pushToken) => {
      await post<void>("/api/v1/auth/logout", refreshToken ? { refreshToken, pushToken } : {});
    },
    changePassword: (input) =>
      post<AuthUser>("/api/v1/auth/change-password", input),
    getMySignInMethods: () => request<MySignInMethods>("/api/v1/auth/my-methods"),
    connectGoogle: (input) => post<MySignInMethods>("/api/v1/auth/my-methods/google", input),
    connectApple: (input) => post<MySignInMethods>("/api/v1/auth/my-methods/apple", input),
    addPassword: (input) => post<MySignInMethods>("/api/v1/auth/my-methods/password", input),
    removeSignInMethod: (method) =>
      request<MySignInMethods>(`/api/v1/auth/my-methods/${method}`, { method: "DELETE" }),
    getMyProfile: () => request<AuthUser>("/api/v1/users/me"),
    updateMyProfile: (input) =>
      request<AuthUser>("/api/v1/users/me", {
        method: "PATCH",
        body: json(input),
      }),
    deleteMyAccount: (input) => post<void>("/api/v1/users/me/deletion", input),
    getOpenCities: () => request<OpenCitiesResponse>("/api/v1/cities"),
    createTeam: (input) => post<TeamDetail>("/api/v1/teams", input),
    getMyTeams: () => request<TeamDetail[]>("/api/v1/teams/mine"),
    getTeam: (teamId) => request<TeamDetail>(`/api/v1/teams/${teamId}`),
    updateTeam: (teamId, input) =>
      request<TeamDetail>(`/api/v1/teams/${teamId}`, {
        method: "PATCH",
        body: json(input),
      }),
    transferTeamCaptain: (teamId, input) =>
      post<TeamDetail>(`/api/v1/teams/${teamId}/captain-transfer`, input),
    archiveTeam: (teamId) => post<TeamDetail>(`/api/v1/teams/${teamId}/archive`),
    reactivateTeam: (teamId) => post<TeamDetail>(`/api/v1/teams/${teamId}/reactivate`),
    getTeamLineups: (teamId) => request<TeamLineup[]>(`/api/v1/teams/${teamId}/lineups`),
    setTeamLineup: (teamId, format, input) =>
      put<TeamLineup>(`/api/v1/teams/${teamId}/lineups/${format}`, input),
    inviteToTeam: async (teamId, input) => {
      await post<void>(`/api/v1/teams/${teamId}/invitations`, input);
    },
    getTeamLink: (teamId) => request<TeamLink | null>(`/api/v1/teams/${teamId}/link`),
    createTeamLink: (teamId) => post<TeamLink>(`/api/v1/teams/${teamId}/link`),
    resetTeamLink: (teamId) => post<TeamLink>(`/api/v1/teams/${teamId}/link/reset`),
    lookUpTeamCode: (code) => post<TeamLinkPreview>("/api/v1/teams/links/lookup", { code }),
    joinTeam: (code) => post<TeamDetail>("/api/v1/teams/links/join", { code }),
    getInvitations: () => request<Invitation[]>("/api/v1/teams/invitations"),
    acceptInvitation: (invitationId) =>
      post<TeamDetail>(`/api/v1/teams/invitations/${invitationId}/accept`),
    declineInvitation: async (invitationId) => {
      await post<void>(`/api/v1/teams/invitations/${invitationId}/decline`);
    },
    removeTeamMember: async (teamId, userId) => {
      await request<void>(`/api/v1/teams/${teamId}/members/${userId}`, { method: "DELETE" });
    },
    leaveTeam: async (teamId, userId) => {
      await request<void>(`/api/v1/teams/${teamId}/members/${userId}`, { method: "DELETE" });
    },
    getPitches: (query) => {
      const params = new URLSearchParams();
      if (query?.city) params.set("city", query.city);
      if (query?.surface) params.set("surface", query.surface);
      if (query?.format) params.set("format", query.format);
      if (query?.maxPriceMinor !== undefined)
        params.set("maxPriceMinor", String(query.maxPriceMinor));
      if (query?.maxPrice !== undefined) params.set("maxPrice", String(query.maxPrice));
      if (query?.lat !== undefined) params.set("lat", String(query.lat));
      if (query?.lng !== undefined) params.set("lng", String(query.lng));
      if (query?.radiusKm !== undefined) params.set("radiusKm", String(query.radiusKm));
      const qs = params.toString();
      return request<Pitch[]>(`/api/v1/pitches${qs ? `?${qs}` : ""}`);
    },
    getMyPitches: () => request<Pitch[]>("/api/v1/pitches/mine"),
    getPitch: (id) => request<PitchDetail>(`/api/v1/pitches/${id}`),
    createPitch: (input) => post<PitchDetail>("/api/v1/pitches", input),
    updatePitch: (id, input) =>
      request<PitchDetail>(`/api/v1/pitches/${id}`, {
        method: "PATCH",
        body: json(input),
      }),
    getPitchGameOptions: (pitchId) =>
      request<GameOption[]>(`/api/v1/pitches/${pitchId}/game-options`),
    createPitchGameOption: (pitchId, input) =>
      post<GameOption>(`/api/v1/pitches/${pitchId}/game-options`, input),
    updatePitchGameOption: (pitchId, optionId, input) =>
      request<GameOption>(`/api/v1/pitches/${pitchId}/game-options/${optionId}`, {
        method: "PATCH",
        body: json(input),
      }),
    getPitchAvailabilityRules: (pitchId) =>
      request<PitchAvailabilityRule[]>(`/api/v1/pitches/${pitchId}/availability-rules`),
    setPitchAvailabilityRules: (pitchId, input) =>
      put<PitchAvailabilityRule[]>(`/api/v1/pitches/${pitchId}/availability-rules`, input),
    createPitchBlock: (pitchId, input) =>
      post<CreatePitchBlockResponse>(`/api/v1/pitches/${pitchId}/blocks`, input),
    cancelPitchBlock: async (pitchId, blockId) => {
      await request<void>(`/api/v1/pitches/${pitchId}/blocks/${blockId}`, {
        method: "DELETE",
      });
    },
    getAvailableSlots: (pitchId, query) => {
      const params = new URLSearchParams();
      params.set("from", query.from);
      params.set("to", query.to);
      params.set("gameOptionId", query.gameOptionId);
      return request<AvailableSlot[]>(
        `/api/v1/pitches/${pitchId}/available-slots?${params.toString()}`,
      );
    },
    // Matchmaking
    createAvailability: (input) =>
      post<TeamAvailability>("/api/v1/matchmaking/availability", input),
    getMyAvailability: () =>
      request<TeamAvailability[]>("/api/v1/matchmaking/availability/mine"),
    getAvailability: (id) =>
      request<TeamAvailability>(`/api/v1/matchmaking/availability/${id}`),
    updateAvailability: (id, input) =>
      request<TeamAvailability>(`/api/v1/matchmaking/availability/${id}`, {
        method: "PATCH",
        body: json(input),
      }),
    cancelAvailability: (id) =>
      request<TeamAvailability>(`/api/v1/matchmaking/availability/${id}`, {
        method: "DELETE",
      }),
    getRecommendations: (availabilityId, query) => {
      const params = new URLSearchParams();
      if (query?.page !== undefined) params.set("page", String(query.page));
      if (query?.pageSize !== undefined) params.set("pageSize", String(query.pageSize));
      const qs = params.toString();
      return request<PaginatedRecommendations>(
        `/api/v1/matchmaking/availability/${availabilityId}/recommendations${qs ? `?${qs}` : ""}`,
      );
    },
    // Match Challenges (Milestone 07)
    createChallenge: (input, idempotencyKey) => {
      const headers: Record<string, string> = {};
      if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
      return request<MatchChallengeDetail>("/api/v1/matchmaking/challenges", {
        method: "POST",
        headers,
        body: json(input),
      });
    },
    getChallengeInbox: (query) => {
      const params = new URLSearchParams();
      if (query?.page !== undefined) params.set("page", String(query.page));
      if (query?.pageSize !== undefined)
        params.set("pageSize", String(query.pageSize));
      if (query?.teamId) params.set("teamId", query.teamId);
      if (query?.status) params.set("status", query.status);
      const qs = params.toString();
      return request<PaginatedMatchChallenges>(
        `/api/v1/matchmaking/challenges/inbox${qs ? `?${qs}` : ""}`,
      );
    },
    getInboxChallenges: (query) => {
      const params = new URLSearchParams();
      if (query?.page !== undefined) params.set("page", String(query.page));
      if (query?.pageSize !== undefined)
        params.set("pageSize", String(query.pageSize));
      if (query?.teamId) params.set("teamId", query.teamId);
      if (query?.status) params.set("status", query.status);
      const qs = params.toString();
      return request<PaginatedMatchChallenges>(
        `/api/v1/matchmaking/challenges/inbox${qs ? `?${qs}` : ""}`,
      );
    },
    getChallengeOutbox: (query) => {
      const params = new URLSearchParams();
      if (query?.page !== undefined) params.set("page", String(query.page));
      if (query?.pageSize !== undefined)
        params.set("pageSize", String(query.pageSize));
      if (query?.teamId) params.set("teamId", query.teamId);
      if (query?.status) params.set("status", query.status);
      const qs = params.toString();
      return request<PaginatedMatchChallenges>(
        `/api/v1/matchmaking/challenges/outbox${qs ? `?${qs}` : ""}`,
      );
    },
    getOutboxChallenges: (query) => {
      const params = new URLSearchParams();
      if (query?.page !== undefined) params.set("page", String(query.page));
      if (query?.pageSize !== undefined)
        params.set("pageSize", String(query.pageSize));
      if (query?.teamId) params.set("teamId", query.teamId);
      if (query?.status) params.set("status", query.status);
      const qs = params.toString();
      return request<PaginatedMatchChallenges>(
        `/api/v1/matchmaking/challenges/outbox${qs ? `?${qs}` : ""}`,
      );
    },
    getChallenge: (id) =>
      request<MatchChallengeDetail>(`/api/v1/matchmaking/challenges/${id}`),
    acceptChallenge: (id, idempotencyKey) => {
      const headers: Record<string, string> = {};
      if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
      return request<MatchChallengeDetail>(
        `/api/v1/matchmaking/challenges/${id}/accept`,
        { method: "POST", headers },
      );
    },
    declineChallenge: (id, idempotencyKey) => {
      const headers: Record<string, string> = {};
      if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
      return request<MatchChallengeDetail>(
        `/api/v1/matchmaking/challenges/${id}/decline`,
        { method: "POST", headers },
      );
    },
    cancelChallenge: (id, idempotencyKey) => {
      const headers: Record<string, string> = {};
      if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
      return request<MatchChallengeDetail>(
        `/api/v1/matchmaking/challenges/${id}/cancel`,
        { method: "POST", headers },
      );
    },
    // Bookings (Milestone 08)
    createBooking: (input, idempotencyKey) =>
      request<BookingDto>("/api/v1/bookings", {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
        body: json(input),
      }),
    getMyBookings: (query) =>
      request<PaginatedBookings>(`/api/v1/bookings/mine${bookingsQueryString(query)}`),
    getOwnerBookings: (query) =>
      request<PaginatedBookings>(`/api/v1/bookings/owner${bookingsQueryString(query)}`),
    getBooking: (id) =>
      request<BookingDetailDto>(`/api/v1/bookings/${id}`),
    confirmBooking: (id, idempotencyKey, input) =>
      request<BookingDto>(`/api/v1/bookings/${id}/confirm`, {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
        body: json(input ?? {}),
      }),
    declineBooking: (id, idempotencyKey, input) =>
      request<BookingDto>(`/api/v1/bookings/${id}/decline`, {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
        body: json(input ?? {}),
      }),
    cancelBooking: (id, input, idempotencyKey) => {
      const headers: Record<string, string> = {};
      if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
      return request<BookingDto>(`/api/v1/bookings/${id}/cancel`, {
        method: "POST",
        headers,
        body: json(input ?? {}),
      });
    },
    updateBookingPaymentStatus: (id, input) =>
      request<BookingDto>(`/api/v1/bookings/${id}/payment`, {
        method: "PATCH",
        body: json(input),
      }),
    createDirectBooking: (input, idempotencyKey) =>
      request<DirectBooking>("/api/v1/bookings/owner/direct", {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
        body: json(input),
      }),
    getDirectBookings: (query) =>
      request<PaginatedDirectBookings>(`/api/v1/bookings/owner/direct${bookingsQueryString(query)}`),
    getDirectBooking: (id) => request<DirectBooking>(`/api/v1/bookings/owner/direct/${id}`),
    updateDirectBooking: (id, input) =>
      patch<DirectBooking>(`/api/v1/bookings/owner/direct/${id}`, input),
    cancelDirectBooking: (id) => post<DirectBooking>(`/api/v1/bookings/owner/direct/${id}/cancel`),
    markDirectBookingDidNotCome: (id) =>
      post<DirectBooking>(`/api/v1/bookings/owner/direct/${id}/did-not-come`),
    updateDirectBookingPayment: (id, input) =>
      patch<DirectBooking>(`/api/v1/bookings/owner/direct/${id}/payment`, input),
    checkWeeklyBooking: (input) =>
      post<WeeklyBookingCheck>("/api/v1/bookings/owner/weekly/check", input),
    createWeeklyBooking: (input, idempotencyKey) =>
      request<WeeklyBooking>("/api/v1/bookings/owner/weekly", {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
        body: json(input),
      }),
    getWeeklyBooking: (id) => request<WeeklyBooking>(`/api/v1/bookings/owner/weekly/${id}`),
    getEndingWeeklyBookings: () =>
      request<EndingWeeklyBookings>("/api/v1/bookings/owner/weekly/ending"),
    updateWeeklyBooking: (id, input) =>
      patch<WeeklyBooking>(`/api/v1/bookings/owner/weekly/${id}`, input),
    checkExtendWeeklyBooking: (id, input) =>
      post<WeeklyBookingCheck>(`/api/v1/bookings/owner/weekly/${id}/extend/check`, input),
    extendWeeklyBooking: (id, input, idempotencyKey) =>
      request<WeeklyBooking>(`/api/v1/bookings/owner/weekly/${id}/extend`, {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
        body: json(input),
      }),
    stopWeeklyBooking: (id, idempotencyKey) =>
      request<WeeklyBooking>(`/api/v1/bookings/owner/weekly/${id}/stop`, {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
      }),
    proposeTournamentSchedule: (input) =>
      post<TournamentSchedule>("/api/v1/tournaments/schedule", input),
    checkTournamentSchedule: (input) =>
      post<TournamentSchedule>("/api/v1/tournaments/schedule/check", input),
    publishTournament: (input, idempotencyKey) =>
      request<Tournament>("/api/v1/tournaments", {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
        body: json(input),
      }),
    listHostedTournaments: () => request<HostedTournament[]>("/api/v1/tournaments/hosted"),
    getTournament: (id) => request<Tournament>(`/api/v1/tournaments/${id}`),
    cancelTournament: (id, input, idempotencyKey) =>
      request<Tournament>(`/api/v1/tournaments/${id}/cancel`, {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
        body: json(input),
      }),
    updateTournament: (id, input) =>
      request<Tournament>(`/api/v1/tournaments/${id}`, { method: "PATCH", body: json(input) }),
    drawTournament: (id, idempotencyKey) =>
      request<Tournament>(`/api/v1/tournaments/${id}/draw`, {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
      }),
    enterTournamentScore: (id, tournamentMatchId, input, idempotencyKey) =>
      request<Tournament>(`/api/v1/tournaments/${id}/matches/${tournamentMatchId}/score`, {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
        body: json(input),
      }),
    reportTournamentNoShow: (id, tournamentMatchId, input, idempotencyKey) =>
      request<Tournament>(`/api/v1/tournaments/${id}/matches/${tournamentMatchId}/no-show`, {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
        body: json(input),
      }),
    moveTournamentMatch: (id, tournamentMatchId, input, idempotencyKey) =>
      request<Tournament>(`/api/v1/tournaments/${id}/matches/${tournamentMatchId}/move`, {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
        body: json(input),
      }),
    listTournamentEntries: (id) =>
      request<TournamentEntry[]>(`/api/v1/tournaments/${id}/entries`),
    acceptTournamentEntry: (id, entryId, idempotencyKey) =>
      request<TournamentEntry>(`/api/v1/tournaments/${id}/entries/${entryId}/accept`, {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
      }),
    declineTournamentEntry: (id, entryId, idempotencyKey) =>
      request<TournamentEntry>(`/api/v1/tournaments/${id}/entries/${entryId}/decline`, {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
      }),
    removeTournamentEntry: (id, entryId, input, idempotencyKey) =>
      request<TournamentEntry>(`/api/v1/tournaments/${id}/entries/${entryId}/remove`, {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
        body: json(input),
      }),
    updateEntryFeePayment: (id, entryId, input) =>
      request<TournamentEntry>(`/api/v1/tournaments/${id}/entries/${entryId}/payment`, {
        method: "PATCH",
        body: json(input),
      }),
    updateTournamentPricePayment: (id, input) =>
      request<Tournament>(`/api/v1/tournaments/${id}/price/payment`, { method: "PATCH", body: json(input) }),
    listPlayerTournaments: () => request<PlayerTournaments>("/api/v1/tournaments"),
    getPlayerTournament: (id) => request<PlayerTournament>(`/api/v1/tournaments/${id}/player-view`),
    listTournamentsWon: (teamId) => request<TournamentWon[]>(`/api/v1/tournaments/won?teamId=${teamId}`),
    checkTournamentEntry: (id, teamId) =>
      request<TournamentEntryCheck>(`/api/v1/tournaments/${id}/entries/check?teamId=${teamId}`),
    askToEnterTournament: (id, teamId, idempotencyKey) =>
      request<TournamentEntry>(`/api/v1/tournaments/${id}/entries`, {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
        body: json({ teamId }),
      }),
    withdrawTournamentEntry: (id, entryId, input, idempotencyKey) =>
      request<TournamentEntry>(`/api/v1/tournaments/${id}/entries/${entryId}/withdraw`, {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
        body: json(input),
      }),
    getTournamentHosting: () => request<TournamentHosting>("/api/v1/tournaments/hosting"),
    proposeTournament: (input, idempotencyKey) =>
      request<TournamentProposal>("/api/v1/tournaments/proposals", {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
        body: json(input),
      }),
    getTournamentProposal: (id) => request<TournamentProposal>(`/api/v1/tournaments/proposals/${id}`),
    confirmTournamentOffer: (id, input, idempotencyKey) =>
      request<TournamentProposal>(`/api/v1/tournaments/proposals/${id}/confirm`, {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
        body: json(input),
      }),
    refuseTournamentProposal: (id, input, idempotencyKey) =>
      request<TournamentProposal>(`/api/v1/tournaments/proposals/${id}/refuse`, {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
        body: json(input),
      }),
    listTournamentProposals: () => request<TournamentProposal[]>("/api/v1/tournaments/proposals"),
    declineTournamentProposal: (id, input, idempotencyKey) =>
      request<TournamentProposal>(`/api/v1/tournaments/proposals/${id}/decline`, {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
        body: json(input),
      }),
    offerTournament: (id, input, idempotencyKey) =>
      request<TournamentProposal>(`/api/v1/tournaments/proposals/${id}/offer`, {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
        body: json(input),
      }),
    withdrawTournamentOffer: (id, idempotencyKey) =>
      request<TournamentProposal>(`/api/v1/tournaments/proposals/${id}/withdraw-offer`, {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
      }),
    getInsights: (query) =>
      request<Insights>(`/api/v1/bookings/owner/insights${insightsQueryString(query)}`),
    getInsightsBookings: (query) =>
      request<PaginatedInsightsBookings>(
        `/api/v1/bookings/owner/insights/bookings${insightsQueryString(query)}`,
      ),
    listBookings: (query) =>
      request<PaginatedBookings>(`/api/v1/bookings${bookingsQueryString(query)}`),
    // Matches (Milestone 09)
    getMyMatches: (query) => {
      const params = new URLSearchParams();
      if (query?.page !== undefined) params.set("page", String(query.page));
      if (query?.pageSize !== undefined) params.set("pageSize", String(query.pageSize));
      if (query?.limit !== undefined) params.set("limit", String(query.limit));
      if (query?.state) params.set("state", query.state);
      const qs = params.toString();
      return request<PaginatedMatches>(`/api/v1/matches/mine${qs ? `?${qs}` : ""}`);
    },
    getOwnerMatches: (query) => {
      const params = new URLSearchParams();
      if (query?.page !== undefined) params.set("page", String(query.page));
      if (query?.pageSize !== undefined) params.set("pageSize", String(query.pageSize));
      if (query?.limit !== undefined) params.set("limit", String(query.limit));
      if (query?.state) params.set("state", query.state);
      if (query?.pitchId) params.set("pitchId", query.pitchId);
      const qs = params.toString();
      return request<PaginatedMatches>(`/api/v1/matches/owner${qs ? `?${qs}` : ""}`);
    },
    getMatch: (id) => request<MatchDetail>(`/api/v1/matches/${id}`),
    getMatchByBooking: (bookingId) =>
      request<ScheduledMatchSummary | MatchDetail>(`/api/v1/matches/by-booking/${bookingId}`),
    getMatchLineups: (id) => request<MatchLineupsResponse>(`/api/v1/matches/${id}/lineups`),
    getMatchReplies: (id, teamId) =>
      request<MatchTeamReplies>(`/api/v1/matches/${id}/replies/${teamId}`),
    setMatchReply: (id, teamId, userId, input) =>
      put<MatchTeamReplies>(`/api/v1/matches/${id}/replies/${teamId}/${userId}`, input),
    putMatchLineup: (id, teamId, input) =>
      put<MatchLineupSnapshot>(`/api/v1/matches/${id}/lineups/${teamId}`, input),
    submitMatchLineup: (id, teamId, input) =>
      put<MatchLineupSnapshot>(`/api/v1/matches/${id}/lineups/${teamId}`, input),
    replaceMatchLineup: (id, teamId, input) =>
      put<MatchLineupSnapshot>(`/api/v1/matches/${id}/lineups/${teamId}?replace=true`, {
        ...input,
        replace: true,
      }),
    // Reputation & Outcomes (Milestone 10)
    reportBookingOutcome: (bookingId, input, idempotencyKey) => {
      const headers: Record<string, string> = {};
      if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
      return request<BookingOutcomeReport>(
        `/api/v1/bookings/${bookingId}/outcome-report`,
        {
          method: "POST",
          headers,
          body: json(input),
        },
      );
    },
    getBookingOutcomeReport: (bookingId) =>
      request<BookingOutcomeReport | null>(
        `/api/v1/bookings/${bookingId}/outcome-report`,
      ),
    acceptTeamOutcome: (teamOutcomeId) =>
      request<BookingTeamOutcome>(
        `/api/v1/bookings/team-outcomes/${teamOutcomeId}/accept`,
        {
          method: "POST",
          body: json({}),
        },
      ),
    disputeTeamOutcome: (teamOutcomeId, input) =>
      request<BookingTeamOutcome>(
        `/api/v1/bookings/team-outcomes/${teamOutcomeId}/dispute`,
        {
          method: "POST",
          body: json(input),
        },
      ),
    getTeamOutcome: (teamOutcomeId) =>
      request<BookingTeamOutcome>(
        `/api/v1/bookings/team-outcomes/${teamOutcomeId}`,
      ),
    getTeamReliability: (teamId) =>
      request<TeamReliabilitySummary>(
        `/api/v1/bookings/teams/${teamId}/reliability`,
      ),
    getViewerActionQueue: () =>
      request<ViewerActionQueueResponse>(`/api/v1/bookings/action-queue`),
    getOwnerActions: () =>
      request<OwnerActionsResponse>(`/api/v1/bookings/owner/actions`),
    createPitchOwner: (input) =>
      post<CreatePitchOwnerResponse>("/api/v1/admin/pitch-owners", input),
    listPitchOwners: () =>
      request<PitchOwnerListResponse>("/api/v1/admin/pitch-owners"),
    resetPitchOwnerPassword: (pitchOwnerId) =>
      post<ResetPitchOwnerPasswordResponse>(
        `/api/v1/admin/pitch-owners/${encodeURIComponent(pitchOwnerId)}/reset-password`,
        {},
      ),
    getAdminBookingOutcomeDisputes: (status) => {
      const qs = status ? `?status=${encodeURIComponent(status)}` : "";
      return request<AdminBookingOutcomeDispute[]>(
        `/api/v1/admin/booking-outcome-disputes${qs}`,
      );
    },
    resolveAdminBookingOutcomeDispute: (disputeId, input) =>
      request<AdminBookingOutcomeDispute>(
        `/api/v1/admin/booking-outcome-disputes/${disputeId}/resolve`,
        {
          method: "POST",
          body: json(input),
        },
      ),

    // Result Consensus & Verification (Milestone 11)
    submitMatchResult: (matchId, input, idempotencyKey) => {
      const headers: Record<string, string> = {};
      if (idempotencyKey) {
        headers["Idempotency-Key"] = idempotencyKey;
        headers["X-Idempotency-Key"] = idempotencyKey;
      }
      return request<MatchResultViewerState>(`/api/v1/matches/${matchId}/results`, {
        method: "POST",
        headers,
        body: json(input),
      });
    },
    getMatchResultStatus: (matchId) =>
      request<MatchResultViewerState>(`/api/v1/matches/${matchId}/results`),
    disputeMatchResult: (matchId, input) =>
      request<MatchResultDispute>(`/api/v1/matches/${matchId}/results/dispute`, {
        method: "POST",
        body: json(input),
      }),
    getAdminMatchResultDisputes: (status) => {
      const qs = status ? `?status=${encodeURIComponent(status)}` : "";
      return request<AdminMatchResultDispute[]>(
        `/api/v1/admin/match-result-disputes${qs}`,
      );
    },
    resolveAdminMatchResultDispute: (disputeId, input) =>
      request<AdminMatchResultDispute>(
        `/api/v1/admin/match-result-disputes/${disputeId}/resolve`,
        {
          method: "POST",
          body: json(input),
        },
      ),

    // Ratings & Leaderboard (Milestone 12)
    getTeamRating: (teamId: string) =>
      request<TeamRatingSummary>(`/api/v1/ratings/teams/${teamId}`),
    getTeamRatingHistory: (teamId: string, query?: PaginationQuery) => {
      const params = new URLSearchParams();
      if (query?.page !== undefined) params.set("page", String(query.page));
      if (query?.pageSize !== undefined) params.set("pageSize", String(query.pageSize));
      const qs = params.toString();
      return request<PaginatedRatingHistory>(
        `/api/v1/ratings/teams/${teamId}/history${qs ? `?${qs}` : ""}`,
      );
    },
    getLeaderboard: (query?: LeaderboardQuery) => {
      const params = new URLSearchParams();
      if (query?.area !== undefined) params.set("area", query.area);
      if (query?.page !== undefined) params.set("page", String(query.page));
      if (query?.pageSize !== undefined) params.set("pageSize", String(query.pageSize));
      const qs = params.toString();
      return request<PaginatedLeaderboard>(
        `/api/v1/ratings/leaderboard${qs ? `?${qs}` : ""}`,
      );
    },
    getPlayerRating: (userId: string) =>
      request<PlayerRatingSummary>(`/api/v1/ratings/players/${userId}`),
    getMyPromotion: () => request<WaitingPromotion>("/api/v1/ratings/me/promotion"),
    markMyMatchesSeen: (matchNumber: number) =>
      post<PlayerSeenMatches>("/api/v1/ratings/me/seen", {
        matchNumber,
      } satisfies MarkMatchesSeenInput),

    // Notifications (Milestone 13)
    getNotifications: (query?: ListNotificationsQuery) => {
      const params = new URLSearchParams();
      if (query?.unread !== undefined) params.set("unread", String(query.unread));
      if (query?.page !== undefined) params.set("page", String(query.page));
      if (query?.pageSize !== undefined) params.set("pageSize", String(query.pageSize));
      const qs = params.toString();
      return request<PaginatedNotifications>(
        `/api/v1/notifications${qs ? `?${qs}` : ""}`,
      );
    },
    markNotificationRead: (id: string) =>
      request<NotificationDto>(`/api/v1/notifications/${id}/read`, {
        method: "POST",
      }),
    markAllNotificationsRead: () =>
      request<MarkAllNotificationsReadResult>(`/api/v1/notifications/read-all`, {
        method: "POST",
      }),
    registerPushDevice: (input) => post<void>("/api/v1/notifications/push/devices", input),
    removePushDevice: (token) =>
      post<void>("/api/v1/notifications/push/devices/remove", { token } satisfies RemovePushDeviceDto),
    getPushSettings: () => request<PushSettings>("/api/v1/notifications/push/settings"),
    updatePushSwitches: (input) =>
      request<PushSettings>("/api/v1/notifications/push/settings", { method: "PATCH", body: json(input) }),
  };
}
