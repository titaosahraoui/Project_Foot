import {
  UserRole,
  SkillLevel,
  PlayerPosition,
  PitchSurface,
  MatchFormat,
  AvailabilityStatus,
  ChallengeStatus,
  BookingStatus,
  OfflinePaymentStatus,
  MatchStatus,
  MatchParticipantRole,
  MatchResultSubmitterRole,
  ResultVerificationMethod,
  BookingTeamOutcomeType,
  BookingTeamOutcomeState,
  TeamMemberRole,
  TeamStatus,
  Prisma,
} from "@prisma/client";
import { prisma } from "../lib/prisma";
import { hashPassword } from "../lib/password";

export const DEV_PASSWORD = "password123";

/**
 * Deterministic UUIDv4 generator.
 * Produces valid, standard UUID format: 8-4-4-4-12 hex chars.
 */
export function makeDeterministicUuid(prefix8: string, index: number): string {
  const hex12 = index.toString(16).padStart(12, "0");
  return `${prefix8.padEnd(8, "0").slice(0, 8)}-0000-4000-8000-${hex12}`;
}

/**
 * Guard against running seed automatically or accidentally in production.
 */
export function assertSeedAllowed(nodeEnv?: string): void {
  if ((nodeEnv !== "development" && nodeEnv !== "test") || process.env.VERCEL_ENV === "production") {
    throw new Error("Refusing to seed database in production environment.");
  }
}

export interface AlgiersDistrict {
  district: string;
  lat: number;
  lng: number;
  teamName: string;
  rating: number;
  wins: number;
  draws: number;
  losses: number;
  matchesPlayed: number;
  reliability: {
    label: "NEW" | "RELIABLE" | "AT_RISK";
    completed: number;
    lateCancellations: number;
    noShows: number;
    resolvedCount: number;
    earnedQuarterPoints: number;
    percentage: number | null;
  };
}

export const ALGIERS_DISTRICTS: AlgiersDistrict[] = [
  {
    district: "Bab El Oued",
    lat: 36.7905,
    lng: 3.0538,
    teamName: "FC Bab El Oued",
    rating: 1420,
    wins: 8,
    draws: 1,
    losses: 0,
    matchesPlayed: 9,
    reliability: {
      label: "RELIABLE",
      completed: 9,
      lateCancellations: 0,
      noShows: 0,
      resolvedCount: 9,
      earnedQuarterPoints: 36,
      percentage: 100,
    },
  },
  {
    district: "Hydra",
    lat: 36.7436,
    lng: 3.0425,
    teamName: "Hydra Athletic Club",
    rating: 1350,
    wins: 6,
    draws: 2,
    losses: 1,
    matchesPlayed: 9,
    reliability: {
      label: "RELIABLE",
      completed: 9,
      lateCancellations: 0,
      noShows: 0,
      resolvedCount: 9,
      earnedQuarterPoints: 36,
      percentage: 100,
    },
  },
  {
    district: "Dely Ibrahim",
    lat: 36.7512,
    lng: 2.9862,
    teamName: "Olympique Dely Ibrahim",
    rating: 1280,
    wins: 5,
    draws: 2,
    losses: 2,
    matchesPlayed: 9,
    reliability: {
      label: "RELIABLE",
      completed: 8,
      lateCancellations: 1,
      noShows: 0,
      resolvedCount: 9,
      earnedQuarterPoints: 33,
      percentage: 92,
    },
  },
  {
    district: "Cheraga",
    lat: 36.7670,
    lng: 2.9550,
    teamName: "Cheraga United",
    rating: 1210,
    wins: 5,
    draws: 1,
    losses: 3,
    matchesPlayed: 9,
    reliability: {
      label: "RELIABLE",
      completed: 9,
      lateCancellations: 0,
      noShows: 0,
      resolvedCount: 9,
      earnedQuarterPoints: 36,
      percentage: 100,
    },
  },
  {
    district: "Kouba",
    lat: 36.7275,
    lng: 3.0845,
    teamName: "Kouba Stars",
    rating: 1150,
    wins: 4,
    draws: 2,
    losses: 3,
    matchesPlayed: 9,
    reliability: {
      label: "RELIABLE",
      completed: 8,
      lateCancellations: 1,
      noShows: 0,
      resolvedCount: 9,
      earnedQuarterPoints: 33,
      percentage: 92,
    },
  },
  {
    district: "Casbah",
    lat: 36.7845,
    lng: 3.0592,
    teamName: "Casbah Warriors",
    rating: 1090,
    wins: 1,
    draws: 0,
    losses: 0,
    matchesPlayed: 1,
    reliability: {
      label: "NEW",
      completed: 1,
      lateCancellations: 0,
      noShows: 0,
      resolvedCount: 1,
      earnedQuarterPoints: 4,
      percentage: null,
    },
  },
  {
    district: "Bir Mourad Rais",
    lat: 36.7325,
    lng: 3.0515,
    teamName: "Bir Mourad Rais FC",
    rating: 1020,
    wins: 0,
    draws: 0,
    losses: 0,
    matchesPlayed: 0,
    reliability: {
      label: "NEW",
      completed: 0,
      lateCancellations: 0,
      noShows: 0,
      resolvedCount: 0,
      earnedQuarterPoints: 0,
      percentage: null,
    },
  },
  {
    district: "Sidi M'Hamed",
    lat: 36.7610,
    lng: 3.0560,
    teamName: "Union Sidi M'Hamed",
    rating: 980,
    wins: 1,
    draws: 0,
    losses: 1,
    matchesPlayed: 2,
    reliability: {
      label: "NEW",
      completed: 2,
      lateCancellations: 0,
      noShows: 0,
      resolvedCount: 2,
      earnedQuarterPoints: 8,
      percentage: null,
    },
  },
  {
    district: "El Biar",
    lat: 36.7682,
    lng: 3.0312,
    teamName: "El Biar Sporting",
    rating: 940,
    wins: 2,
    draws: 1,
    losses: 5,
    matchesPlayed: 8,
    reliability: {
      label: "AT_RISK",
      completed: 4,
      lateCancellations: 2,
      noShows: 2,
      resolvedCount: 8,
      earnedQuarterPoints: 18,
      percentage: 56,
    },
  },
  {
    district: "Ben Aknoun",
    lat: 36.7565,
    lng: 3.0125,
    teamName: "Ben Aknoun Tigers",
    rating: 900,
    wins: 1,
    draws: 2,
    losses: 5,
    matchesPlayed: 8,
    reliability: {
      label: "AT_RISK",
      completed: 3,
      lateCancellations: 1,
      noShows: 4,
      resolvedCount: 8,
      earnedQuarterPoints: 13,
      percentage: 41,
    },
  },
  {
    district: "Belouizdad",
    lat: 36.7485,
    lng: 3.0715,
    teamName: "Belouizdad Pioneers",
    rating: 870,
    wins: 1,
    draws: 1,
    losses: 6,
    matchesPlayed: 8,
    reliability: {
      label: "AT_RISK",
      completed: 4,
      lateCancellations: 2,
      noShows: 2,
      resolvedCount: 8,
      earnedQuarterPoints: 18,
      percentage: 56,
    },
  },
  {
    district: "Hussein Dey",
    lat: 36.7445,
    lng: 3.0900,
    teamName: "Hussein Dey Gunners",
    rating: 850,
    wins: 0,
    draws: 2,
    losses: 6,
    matchesPlayed: 8,
    reliability: {
      label: "RELIABLE",
      completed: 8,
      lateCancellations: 0,
      noShows: 0,
      resolvedCount: 8,
      earnedQuarterPoints: 32,
      percentage: 100,
    },
  },
];

export async function runPilotSeed(db = prisma) {
  assertSeedAllowed(process.env.NODE_ENV);

  console.info("--- Starting FootConnect Algiers Pilot Seed (M14-T01) ---");

  // Pre-compute argon2 hash once for all seed accounts
  const passwordHash = await hashPassword(DEV_PASSWORD);

  // 1. Seed Admin User
  const adminId = makeDeterministicUuid("admin001", 1);
  await db.user.upsert({
    where: { email: "admin@example.test" },
    create: {
      id: adminId,
      email: "admin@example.test",
      displayName: "Pilot Admin",
      passwordHash,
      roles: [UserRole.ADMIN, UserRole.PLAYER],
      mustChangePassword: false,
      skillLevel: SkillLevel.ADVANCED,
      position: PlayerPosition.MID,
      lat: 36.7538,
      lng: 3.0588,
      bio: "FootConnect Algiers Pilot Administrator",
    },
    update: {
      displayName: "Pilot Admin",
      passwordHash,
      roles: [UserRole.ADMIN, UserRole.PLAYER],
      mustChangePassword: false,
      lat: 36.7538,
      lng: 3.0588,
    },
  });

  // 2. Seed 5 Pitch Owners
  const ownerConfigs = [
    { name: "Pilot Owner Hydra", district: "Hydra", email: "owner.hydra@example.test", lat: 36.7436, lng: 3.0425 },
    { name: "Pilot Owner Cheraga", district: "Cheraga", email: "owner.cheraga@example.test", lat: 36.7670, lng: 2.9550 },
    { name: "Pilot Owner Kouba", district: "Kouba", email: "owner.kouba@example.test", lat: 36.7275, lng: 3.0845 },
    { name: "Pilot Owner Dely", district: "Dely Ibrahim", email: "owner.dely@example.test", lat: 36.7512, lng: 2.9862 },
    { name: "Pilot Owner Belouizdad", district: "Belouizdad", email: "owner.belouizdad@example.test", lat: 36.7485, lng: 3.0715 },
  ];

  const pitchOwners = await Promise.all(
    ownerConfigs.map((cfg, idx) => {
      const ownerId = makeDeterministicUuid("owner001", idx + 1);
      return db.user.upsert({
        where: { email: cfg.email },
        create: {
          id: ownerId,
          email: cfg.email,
          displayName: cfg.name,
          passwordHash,
          roles: [UserRole.PITCH_OWNER],
          mustChangePassword: false,
          lat: cfg.lat,
          lng: cfg.lng,
          bio: `Verified pitch owner in ${cfg.district}, Algiers`,
        },
        update: {
          displayName: cfg.name,
          passwordHash,
          roles: [UserRole.PITCH_OWNER],
          mustChangePassword: false,
          lat: cfg.lat,
          lng: cfg.lng,
        },
      });
    }),
  );

  // 3. Seed 8 Pitches across Algiers with DZD pricing
  const pitchConfigs = [
    {
      name: "Stade Hydra 7v7",
      address: "Rue Djamel Cherif, Hydra",
      ownerIdx: 0,
      lat: 36.7436,
      lng: 3.0425,
      priceMinor: 450000, // 4,500 DZD
      amenities: ["LIGHTING", "CHANGING_ROOMS", "PARKING", "SHOWERS"],
    },
    {
      name: "Arena Cheraga 7v7",
      address: "Zone d'Activite, Cheraga",
      ownerIdx: 1,
      lat: 36.7670,
      lng: 2.9550,
      priceMinor: 400000, // 4,000 DZD
      amenities: ["LIGHTING", "CHANGING_ROOMS", "PARKING", "CAFE"],
    },
    {
      name: "Complexe Kouba Foot",
      address: "Avenue des Freres Abdeslami, Kouba",
      ownerIdx: 2,
      lat: 36.7275,
      lng: 3.0845,
      priceMinor: 380000, // 3,800 DZD
      amenities: ["LIGHTING", "CHANGING_ROOMS", "SHOWERS"],
    },
    {
      name: "Dely Ibrahim Sport Park",
      address: "Route de Ain Allah, Dely Ibrahim",
      ownerIdx: 3,
      lat: 36.7512,
      lng: 2.9862,
      priceMinor: 420000, // 4,200 DZD
      amenities: ["LIGHTING", "CHANGING_ROOMS", "PARKING"],
    },
    {
      name: "Belouizdad Urban Pitch",
      address: "Rue Mohamed Belouizdad, Belouizdad",
      ownerIdx: 4,
      lat: 36.7485,
      lng: 3.0715,
      priceMinor: 350000, // 3,500 DZD
      amenities: ["LIGHTING", "CHANGING_ROOMS"],
    },
    {
      name: "Bab El Oued Sea Arena",
      address: "Boulevard Colonel Mira, Bab El Oued",
      ownerIdx: 0,
      lat: 36.7905,
      lng: 3.0538,
      priceMinor: 350000, // 3,500 DZD
      amenities: ["LIGHTING", "CAFE"],
    },
    {
      name: "Ben Aknoun Green Park",
      address: "Chemin Doudou Mokhtar, Ben Aknoun",
      ownerIdx: 3,
      lat: 36.7565,
      lng: 3.0125,
      priceMinor: 500000, // 5,000 DZD
      amenities: ["LIGHTING", "CHANGING_ROOMS", "PARKING", "SHOWERS", "CAFE"],
    },
    {
      name: "El Biar Panoramic Pitch",
      address: "Boulevard Bougara, El Biar",
      ownerIdx: 2,
      lat: 36.7682,
      lng: 3.0312,
      priceMinor: 480000, // 4,800 DZD
      amenities: ["LIGHTING", "CHANGING_ROOMS", "PARKING"],
    },
  ];

  const pitches = await Promise.all(
    pitchConfigs.map((cfg, idx) => {
      const pitchId = makeDeterministicUuid("pitch001", idx + 1);
      const owner = pitchOwners[cfg.ownerIdx]!;
      return db.pitch.upsert({
        where: { id: pitchId },
        create: {
          id: pitchId,
          ownerId: owner.id,
          name: cfg.name,
          address: cfg.address,
          city: "Algiers",
          lat: cfg.lat,
          lng: cfg.lng,
          surface: PitchSurface.ARTIFICIAL_TURF,
          currency: "DZD",
          amenities: cfg.amenities,
          isActive: true,
        },
        update: {
          ownerId: owner.id,
          name: cfg.name,
          address: cfg.address,
          city: "Algiers",
          lat: cfg.lat,
          lng: cfg.lng,
          surface: PitchSurface.ARTIFICIAL_TURF,
          currency: "DZD",
          amenities: cfg.amenities,
          isActive: true,
        },
      });
    }),
  );

  // Two 7-a-side Game Options per Pitch: 60 minutes at the base price, 90 minutes at 1.5x.
  await Promise.all(
    pitches.flatMap((pitch, idx) =>
      [
        { durationMinutes: 60, priceAmountMinor: pitchConfigs[idx]!.priceMinor },
        { durationMinutes: 90, priceAmountMinor: pitchConfigs[idx]!.priceMinor * 1.5 },
      ].map((o) => {
        const id = makeDeterministicUuid("gopt001", idx * 2 + (o.durationMinutes === 60 ? 1 : 2));
        const data = { pitchId: pitch.id, format: MatchFormat.SEVEN_A_SIDE, ...o, isActive: true };
        return db.gameOption.upsert({ where: { id }, create: { id, ...data }, update: data });
      }),
    ),
  );

  // 4. Seed Recurring Evening and Weekend Availability Rules for each Pitch
  const rulePromises: Promise<unknown>[] = [];
  let ruleSequence = 1;
  for (const pitch of pitches) {
    const rules = [
      // Sun to Thu evenings (18:00 to 23:00)
      { dayOfWeek: 0, startMinute: 1080, endMinute: 1380 },
      { dayOfWeek: 1, startMinute: 1080, endMinute: 1380 },
      { dayOfWeek: 2, startMinute: 1080, endMinute: 1380 },
      { dayOfWeek: 3, startMinute: 1080, endMinute: 1380 },
      { dayOfWeek: 4, startMinute: 1080, endMinute: 1380 },
      // Friday afternoon/evening (14:00 to 23:00)
      { dayOfWeek: 5, startMinute: 840, endMinute: 1380 },
      // Saturday morning (09:00 to 13:00) & evening (16:00 to 23:00)
      { dayOfWeek: 6, startMinute: 540, endMinute: 780 },
      { dayOfWeek: 6, startMinute: 960, endMinute: 1380 },
    ];

    for (const r of rules) {
      const ruleId = makeDeterministicUuid("prule001", ruleSequence++);
      rulePromises.push(
        db.pitchAvailabilityRule.upsert({
          where: { id: ruleId },
          create: {
            id: ruleId,
            pitchId: pitch.id,
            dayOfWeek: r.dayOfWeek,
            startMinute: r.startMinute,
            endMinute: r.endMinute,
            timezone: "Africa/Algiers",
            isActive: true,
          },
          update: {
            pitchId: pitch.id,
            dayOfWeek: r.dayOfWeek,
            startMinute: r.startMinute,
            endMinute: r.endMinute,
            timezone: "Africa/Algiers",
            isActive: true,
          },
        }),
      );
    }
  }
  await Promise.all(rulePromises);

  // 5. Seed 12 Teams across Algiers districts
  const teams = await Promise.all(
    ALGIERS_DISTRICTS.map((dist, idx) => {
      const teamId = makeDeterministicUuid("team0001", idx + 1);
      return db.team.upsert({
        where: { id: teamId },
        create: {
          id: teamId,
          name: dist.teamName,
          lat: dist.lat,
          lng: dist.lng,
          status: TeamStatus.ACTIVE,
        },
        update: {
          name: dist.teamName,
          lat: dist.lat,
          lng: dist.lng,
          status: TeamStatus.ACTIVE,
        },
      });
    }),
  );

  // 6. Seed Ratings & Reliability for each team
  await Promise.all(
    teams.flatMap((team, i) => {
      const dist = ALGIERS_DISTRICTS[i]!;
      return [
        db.teamRating.upsert({
          where: { teamId: team.id },
          create: {
            teamId: team.id,
            rating: dist.rating,
            matchesPlayed: dist.matchesPlayed,
            wins: dist.wins,
            draws: dist.draws,
            losses: dist.losses,
          },
          update: {
            rating: dist.rating,
            matchesPlayed: dist.matchesPlayed,
            wins: dist.wins,
            draws: dist.draws,
            losses: dist.losses,
          },
        }),
        db.teamReliability.upsert({
          where: { teamId: team.id },
          create: {
            teamId: team.id,
            completed: dist.reliability.completed,
            lateCancellations: dist.reliability.lateCancellations,
            noShows: dist.reliability.noShows,
            resolvedCount: dist.reliability.resolvedCount,
            earnedQuarterPoints: dist.reliability.earnedQuarterPoints,
            percentage: dist.reliability.percentage,
          },
          update: {
            completed: dist.reliability.completed,
            lateCancellations: dist.reliability.lateCancellations,
            noShows: dist.reliability.noShows,
            resolvedCount: dist.reliability.resolvedCount,
            earnedQuarterPoints: dist.reliability.earnedQuarterPoints,
            percentage: dist.reliability.percentage,
          },
        }),
      ];
    }),
  );

  // 7. Seed 8 Players per 7v7 Team (96 players total)
  const positionTemplates: { pos: PlayerPosition; code: string }[] = [
    { pos: PlayerPosition.GK, code: "GK" },
    { pos: PlayerPosition.DEF, code: "LCB" },
    { pos: PlayerPosition.DEF, code: "RCB" },
    { pos: PlayerPosition.MID, code: "LCM" },
    { pos: PlayerPosition.MID, code: "RCM" },
    { pos: PlayerPosition.MID, code: "CAM" },
    { pos: PlayerPosition.FWD, code: "ST" },
    { pos: PlayerPosition.FLEX, code: "SUB" },
  ];

  interface PlayerSeedItem {
    id: string;
    email: string;
    displayName: string;
    skillLevel: SkillLevel;
    position: PlayerPosition;
    lat: number;
    lng: number;
    bio: string;
    teamId: string;
    isCaptain: boolean;
    playerIndex: number;
  }

  const playerSeedItems: PlayerSeedItem[] = [];
  const allPlayersByTeam: { teamId: string; players: { id: string; email: string; name: string; isCaptain: boolean }[] }[] = [];

  for (let t = 0; t < teams.length; t++) {
    const team = teams[t]!;
    const dist = ALGIERS_DISTRICTS[t]!;
    const teamPlayers: { id: string; email: string; name: string; isCaptain: boolean }[] = [];

    const skillLevel =
      dist.rating >= 1300
        ? SkillLevel.PRO
        : dist.rating >= 1150
          ? SkillLevel.ADVANCED
          : dist.rating >= 950
            ? SkillLevel.INTERMEDIATE
            : SkillLevel.BEGINNER;

    for (let p = 0; p < 8; p++) {
      const playerIndex = t * 8 + p + 1;
      const playerId = makeDeterministicUuid("user0001", playerIndex);
      const isCaptain = p === 0;
      const tPad = (t + 1).toString().padStart(2, "0");
      const pPad = (p + 1).toString().padStart(2, "0");
      const email = `player.t${tPad}.p${pPad}@example.test`;
      const displayName = `Pilot Player T${tPad}-P${pPad}${isCaptain ? " (C)" : ""}`;
      const template = positionTemplates[p]!;

      const jitterLat = dist.lat + ((p % 3) - 1) * 0.002;
      const jitterLng = dist.lng + ((Math.floor(p / 3)) - 1) * 0.002;

      playerSeedItems.push({
        id: playerId,
        email,
        displayName,
        skillLevel,
        position: template.pos,
        lat: jitterLat,
        lng: jitterLng,
        bio: `${dist.teamName} squad member (${template.code})`,
        teamId: team.id,
        isCaptain,
        playerIndex,
      });

      teamPlayers.push({ id: playerId, email, name: displayName, isCaptain });
    }

    allPlayersByTeam.push({ teamId: team.id, players: teamPlayers });
  }

  // Wave 1: Upsert all 96 users in parallel
  await Promise.all(
    playerSeedItems.map((item) =>
      db.user.upsert({
        where: { email: item.email },
        create: {
          id: item.id,
          email: item.email,
          displayName: item.displayName,
          passwordHash,
          roles: [UserRole.PLAYER],
          mustChangePassword: false,
          skillLevel: item.skillLevel,
          position: item.position,
          lat: item.lat,
          lng: item.lng,
          bio: item.bio,
        },
        update: {
          displayName: item.displayName,
          passwordHash,
          roles: [UserRole.PLAYER],
          mustChangePassword: false,
          skillLevel: item.skillLevel,
          position: item.position,
          lat: item.lat,
          lng: item.lng,
        },
      }),
    ),
  );

  // Wave 2: Upsert all 96 memberships in parallel
  await Promise.all(
    playerSeedItems.map((item) =>
      db.teamMembership.upsert({
        where: { teamId_userId: { teamId: item.teamId, userId: item.id } },
        create: {
          id: makeDeterministicUuid("tmem0001", item.playerIndex),
          teamId: item.teamId,
          userId: item.id,
          role: item.isCaptain ? TeamMemberRole.CAPTAIN : TeamMemberRole.MEMBER,
          status: "ACTIVE",
        },
        update: {
          role: item.isCaptain ? TeamMemberRole.CAPTAIN : TeamMemberRole.MEMBER,
          status: "ACTIVE",
        },
      }),
    ),
  );

  // Wave 3: Upsert 12 team lineups in parallel
  await Promise.all(
    teams.map((team, t) => {
      const captain = allPlayersByTeam[t]!.players[0]!;
      const lineupId = makeDeterministicUuid("lineup01", t + 1);
      return db.teamLineup.upsert({
        where: { teamId_format: { teamId: team.id, format: "SEVEN_A_SIDE" } },
        create: {
          id: lineupId,
          teamId: team.id,
          format: "SEVEN_A_SIDE",
          formationCode: "2-3-1",
          updatedById: captain.id,
        },
        update: {
          formationCode: "2-3-1",
          updatedById: captain.id,
        },
      });
    }),
  );

  // Wave 4: Upsert 84 team lineup slots in parallel
  const slotPromises: Promise<unknown>[] = [];
  for (let t = 0; t < teams.length; t++) {
    const lineupId = makeDeterministicUuid("lineup01", t + 1);
    const teamSquad = allPlayersByTeam[t]!;
    for (let s = 0; s < 7; s++) {
      const slotId = makeDeterministicUuid("slot0001", t * 7 + s + 1);
      const player = teamSquad.players[s]!;
      const template = positionTemplates[s]!;

      slotPromises.push(
        db.teamLineupSlot.upsert({
          where: { lineupId_sortOrder: { lineupId, sortOrder: s + 1 } },
          create: {
            id: slotId,
            lineupId,
            userId: player.id,
            positionCode: template.code,
            sortOrder: s + 1,
          },
          update: {
            userId: player.id,
            positionCode: template.code,
          },
        }),
      );
    }
  }
  await Promise.all(slotPromises);

  // -------------------------------------------------------------------------
  // SCENARIO SEEDING (Availability, Challenges, Bookings, Matches, History)
  // -------------------------------------------------------------------------
  const now = new Date();
  const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0));

  const addDays = (days: number, hourUtc = 18, minuteUtc = 0): Date => {
    const d = new Date(todayUtc);
    d.setUTCDate(d.getUTCDate() + days);
    d.setUTCHours(hourUtc, minuteUtc, 0, 0);
    return d;
  };

  const subDays = (days: number, hourUtc = 18, minuteUtc = 0): Date => {
    const d = new Date(todayUtc);
    d.setUTCDate(d.getUTCDate() - days);
    d.setUTCHours(hourUtc, minuteUtc, 0, 0);
    return d;
  };

  // Safe indexed references
  const team1 = teams[0]!;
  const team2 = teams[1]!;
  const team3 = teams[2]!;
  const team4 = teams[3]!;
  const team5 = teams[4]!;
  const team6 = teams[5]!;
  const team7 = teams[6]!;
  const team9 = teams[8]!;

  const captain1 = allPlayersByTeam[0]!.players[0]!;
  const captain2 = allPlayersByTeam[1]!.players[0]!;
  const captain3 = allPlayersByTeam[2]!.players[0]!;
  const captain4 = allPlayersByTeam[3]!.players[0]!;
  const captain5 = allPlayersByTeam[4]!.players[0]!;
  const captain6 = allPlayersByTeam[5]!.players[0]!;
  const captain7 = allPlayersByTeam[6]!.players[0]!;
  const captain9 = allPlayersByTeam[8]!.players[0]!;

  const pitch1 = pitches[0]!;
  const pitch2 = pitches[1]!;
  const pitch3 = pitches[2]!;
  const pitch4 = pitches[3]!;

  // Scenario 1: Open Availability (Team 7 - Bir Mourad Rais FC)
  const openAvailId = makeDeterministicUuid("avail001", 1);
  await db.teamAvailability.upsert({
    where: { id: openAvailId },
    create: {
      id: openAvailId,
      teamId: team7.id,
      createdById: captain7.id,
      startAt: addDays(2, 18, 0),
      endAt: addDays(2, 20, 0),
      format: MatchFormat.SEVEN_A_SIDE,
      originLat: ALGIERS_DISTRICTS[6]!.lat,
      originLng: ALGIERS_DISTRICTS[6]!.lng,
      radiusKm: 10,
      eloTolerance: 150,
      message: "Looking for friendly 7v7 match this weekend in Bir Mourad Rais area.",
      status: AvailabilityStatus.OPEN,
      expiresAt: addDays(2, 17, 0),
    },
    update: {
      teamId: team7.id,
      createdById: captain7.id,
      startAt: addDays(2, 18, 0),
      endAt: addDays(2, 20, 0),
      format: MatchFormat.SEVEN_A_SIDE,
      status: AvailabilityStatus.OPEN,
      expiresAt: addDays(2, 17, 0),
    },
  });

  // Scenario 2: One Pending Challenge (Team 1 Bab El Oued vs Team 2 Hydra)
  const t1AvailPendingId = makeDeterministicUuid("avail001", 2);
  const t2AvailPendingId = makeDeterministicUuid("avail001", 3);

  await db.teamAvailability.upsert({
    where: { id: t1AvailPendingId },
    create: {
      id: t1AvailPendingId,
      teamId: team1.id,
      createdById: captain1.id,
      startAt: addDays(3, 18, 0),
      endAt: addDays(3, 20, 0),
      format: MatchFormat.SEVEN_A_SIDE,
      originLat: ALGIERS_DISTRICTS[0]!.lat,
      originLng: ALGIERS_DISTRICTS[0]!.lng,
      radiusKm: 10,
      eloTolerance: 150,
      message: "Ready for high-tier challenge.",
      status: AvailabilityStatus.OPEN,
      expiresAt: addDays(3, 17, 0),
    },
    update: {
      startAt: addDays(3, 18, 0),
      endAt: addDays(3, 20, 0),
      status: AvailabilityStatus.OPEN,
      expiresAt: addDays(3, 17, 0),
    },
  });

  await db.teamAvailability.upsert({
    where: { id: t2AvailPendingId },
    create: {
      id: t2AvailPendingId,
      teamId: team2.id,
      createdById: captain2.id,
      startAt: addDays(3, 18, 0),
      endAt: addDays(3, 20, 0),
      format: MatchFormat.SEVEN_A_SIDE,
      originLat: ALGIERS_DISTRICTS[1]!.lat,
      originLng: ALGIERS_DISTRICTS[1]!.lng,
      radiusKm: 10,
      eloTolerance: 150,
      message: "Looking for top-table rivalry.",
      status: AvailabilityStatus.OPEN,
      expiresAt: addDays(3, 17, 0),
    },
    update: {
      startAt: addDays(3, 18, 0),
      endAt: addDays(3, 20, 0),
      status: AvailabilityStatus.OPEN,
      expiresAt: addDays(3, 17, 0),
    },
  });

  const pendingChallengeId = makeDeterministicUuid("chlng001", 1);
  await db.matchChallenge.upsert({
    where: { id: pendingChallengeId },
    create: {
      id: pendingChallengeId,
      challengerTeamId: team1.id,
      opponentTeamId: team2.id,
      challengerAvailabilityId: t1AvailPendingId,
      opponentAvailabilityId: t2AvailPendingId,
      organizerUserId: captain1.id,
      format: MatchFormat.SEVEN_A_SIDE,
      startAt: addDays(3, 18, 0),
      endAt: addDays(3, 19, 30),
      originLat: 36.7500,
      originLng: 3.0500,
      radiusKm: 10,
      responseDeadline: addDays(2, 12, 0),
      status: ChallengeStatus.PENDING,
      message: "Challenge for the top spot in Algiers!",
    },
    update: {
      startAt: addDays(3, 18, 0),
      endAt: addDays(3, 19, 30),
      responseDeadline: addDays(2, 12, 0),
      status: ChallengeStatus.PENDING,
    },
  });

  // Scenario 3: One Accepted Challenge & One Pending Booking
  const t3AvailAcceptedId = makeDeterministicUuid("avail001", 4);
  const t4AvailAcceptedId = makeDeterministicUuid("avail001", 5);

  await db.teamAvailability.upsert({
    where: { id: t3AvailAcceptedId },
    create: {
      id: t3AvailAcceptedId,
      teamId: team3.id,
      createdById: captain3.id,
      startAt: addDays(2, 18, 0),
      endAt: addDays(2, 20, 0),
      format: MatchFormat.SEVEN_A_SIDE,
      originLat: ALGIERS_DISTRICTS[2]!.lat,
      originLng: ALGIERS_DISTRICTS[2]!.lng,
      radiusKm: 10,
      status: AvailabilityStatus.MATCHED,
      matchedAt: todayUtc,
      expiresAt: addDays(2, 17, 0),
    },
    update: {
      startAt: addDays(2, 18, 0),
      endAt: addDays(2, 20, 0),
      status: AvailabilityStatus.MATCHED,
    },
  });

  await db.teamAvailability.upsert({
    where: { id: t4AvailAcceptedId },
    create: {
      id: t4AvailAcceptedId,
      teamId: team4.id,
      createdById: captain4.id,
      startAt: addDays(2, 18, 0),
      endAt: addDays(2, 20, 0),
      format: MatchFormat.SEVEN_A_SIDE,
      originLat: ALGIERS_DISTRICTS[3]!.lat,
      originLng: ALGIERS_DISTRICTS[3]!.lng,
      radiusKm: 10,
      status: AvailabilityStatus.MATCHED,
      matchedAt: todayUtc,
      expiresAt: addDays(2, 17, 0),
    },
    update: {
      startAt: addDays(2, 18, 0),
      endAt: addDays(2, 20, 0),
      status: AvailabilityStatus.MATCHED,
    },
  });

  const acceptedChallengeId = makeDeterministicUuid("chlng001", 2);
  await db.matchChallenge.upsert({
    where: { id: acceptedChallengeId },
    create: {
      id: acceptedChallengeId,
      challengerTeamId: team3.id,
      opponentTeamId: team4.id,
      challengerAvailabilityId: t3AvailAcceptedId,
      opponentAvailabilityId: t4AvailAcceptedId,
      organizerUserId: captain3.id,
      format: MatchFormat.SEVEN_A_SIDE,
      startAt: addDays(2, 18, 0),
      endAt: addDays(2, 19, 30),
      originLat: 36.7600,
      originLng: 2.9700,
      radiusKm: 10,
      responseDeadline: addDays(1, 12, 0),
      bookingDeadline: addDays(2, 12, 0),
      status: ChallengeStatus.ACCEPTED,
      respondedAt: todayUtc,
      message: "Agreed to play at Arena Cheraga.",
    },
    update: {
      startAt: addDays(2, 18, 0),
      endAt: addDays(2, 19, 30),
      bookingDeadline: addDays(2, 12, 0),
      status: ChallengeStatus.ACCEPTED,
    },
  });

  const pendingBookingId = makeDeterministicUuid("book0001", 1);
  await db.booking.upsert({
    where: { id: pendingBookingId },
    create: {
      id: pendingBookingId,
      pitchId: pitch2.id, // Arena Cheraga
      challengeId: acceptedChallengeId,
      organizerUserId: captain3.id,
      challengerTeamId: team3.id,
      opponentTeamId: team4.id,
      startAt: addDays(2, 18, 0),
      endAt: addDays(2, 19, 30),
      priceAmountMinor: pitchConfigs[1]!.priceMinor * 1.5,
      currency: "DZD",
      status: BookingStatus.PENDING_OWNER_CONFIRMATION,
      paymentStatus: OfflinePaymentStatus.UNPAID,
      ownerResponseDeadline: addDays(1, 18, 0),
    },
    update: {
      startAt: addDays(2, 18, 0),
      endAt: addDays(2, 19, 30),
      ownerResponseDeadline: addDays(1, 18, 0),
      status: BookingStatus.PENDING_OWNER_CONFIRMATION,
    },
  });

  // Scenario 4: One Scheduled Match (Team 5 Kouba Stars vs Team 6 Casbah Warriors)
  const t5AvailScheduledId = makeDeterministicUuid("avail001", 6);
  const t6AvailScheduledId = makeDeterministicUuid("avail001", 7);

  await db.teamAvailability.upsert({
    where: { id: t5AvailScheduledId },
    create: {
      id: t5AvailScheduledId,
      teamId: team5.id,
      createdById: captain5.id,
      startAt: addDays(1, 18, 0),
      endAt: addDays(1, 20, 0),
      format: MatchFormat.SEVEN_A_SIDE,
      originLat: ALGIERS_DISTRICTS[4]!.lat,
      originLng: ALGIERS_DISTRICTS[4]!.lng,
      radiusKm: 10,
      status: AvailabilityStatus.MATCHED,
      matchedAt: todayUtc,
      expiresAt: addDays(1, 17, 0),
    },
    update: {
      startAt: addDays(1, 18, 0),
      endAt: addDays(1, 20, 0),
      status: AvailabilityStatus.MATCHED,
    },
  });

  await db.teamAvailability.upsert({
    where: { id: t6AvailScheduledId },
    create: {
      id: t6AvailScheduledId,
      teamId: team6.id,
      createdById: captain6.id,
      startAt: addDays(1, 18, 0),
      endAt: addDays(1, 20, 0),
      format: MatchFormat.SEVEN_A_SIDE,
      originLat: ALGIERS_DISTRICTS[5]!.lat,
      originLng: ALGIERS_DISTRICTS[5]!.lng,
      radiusKm: 10,
      status: AvailabilityStatus.MATCHED,
      matchedAt: todayUtc,
      expiresAt: addDays(1, 17, 0),
    },
    update: {
      startAt: addDays(1, 18, 0),
      endAt: addDays(1, 20, 0),
      status: AvailabilityStatus.MATCHED,
    },
  });

  const scheduledChallengeId = makeDeterministicUuid("chlng001", 3);
  await db.matchChallenge.upsert({
    where: { id: scheduledChallengeId },
    create: {
      id: scheduledChallengeId,
      challengerTeamId: team5.id,
      opponentTeamId: team6.id,
      challengerAvailabilityId: t5AvailScheduledId,
      opponentAvailabilityId: t6AvailScheduledId,
      organizerUserId: captain5.id,
      format: MatchFormat.SEVEN_A_SIDE,
      startAt: addDays(1, 18, 0),
      endAt: addDays(1, 19, 30),
      originLat: 36.7500,
      originLng: 3.0700,
      radiusKm: 10,
      responseDeadline: todayUtc,
      bookingDeadline: addDays(1, 12, 0),
      status: ChallengeStatus.ACCEPTED,
      respondedAt: todayUtc,
    },
    update: {
      startAt: addDays(1, 18, 0),
      endAt: addDays(1, 19, 30),
      status: ChallengeStatus.ACCEPTED,
    },
  });

  const confirmedBookingId = makeDeterministicUuid("book0001", 2);
  await db.booking.upsert({
    where: { id: confirmedBookingId },
    create: {
      id: confirmedBookingId,
      pitchId: pitch3.id, // Complexe Kouba Foot
      challengeId: scheduledChallengeId,
      organizerUserId: captain5.id,
      challengerTeamId: team5.id,
      opponentTeamId: team6.id,
      startAt: addDays(1, 18, 0),
      endAt: addDays(1, 19, 30),
      priceAmountMinor: pitchConfigs[2]!.priceMinor * 1.5,
      currency: "DZD",
      status: BookingStatus.CONFIRMED,
      paymentStatus: OfflinePaymentStatus.PAID_AT_VENUE,
      confirmedAt: todayUtc,
      ownerResponseDeadline: todayUtc,
    },
    update: {
      startAt: addDays(1, 18, 0),
      endAt: addDays(1, 19, 30),
      status: BookingStatus.CONFIRMED,
      paymentStatus: OfflinePaymentStatus.PAID_AT_VENUE,
    },
  });

  const scheduledMatchId = makeDeterministicUuid("match001", 1);
  const scheduledMatch = await db.match.upsert({
    where: { bookingId: confirmedBookingId },
    create: {
      id: scheduledMatchId,
      bookingId: confirmedBookingId,
      homeTeamId: team5.id,
      awayTeamId: team6.id,
      homeCaptainId: captain5.id,
      awayCaptainId: captain6.id,
      pitchOwnerId: pitch3.ownerId,
      startAt: addDays(1, 18, 0),
      endAt: addDays(1, 19, 30),
      format: MatchFormat.SEVEN_A_SIDE,
      status: MatchStatus.SCHEDULED,
    },
    update: {
      startAt: addDays(1, 18, 0),
      endAt: addDays(1, 19, 30),
      status: MatchStatus.SCHEDULED,
    },
  });

  await db.matchParticipant.upsert({
    where: { matchId_teamId: { matchId: scheduledMatch.id, teamId: team5.id } },
    create: {
      id: makeDeterministicUuid("part0001", 1),
      matchId: scheduledMatch.id,
      teamId: team5.id,
      captainId: captain5.id,
      role: MatchParticipantRole.HOME,
    },
    update: { role: MatchParticipantRole.HOME },
  });

  await db.matchParticipant.upsert({
    where: { matchId_teamId: { matchId: scheduledMatch.id, teamId: team6.id } },
    create: {
      id: makeDeterministicUuid("part0001", 2),
      matchId: scheduledMatch.id,
      teamId: team6.id,
      captainId: captain6.id,
      role: MatchParticipantRole.AWAY,
    },
    update: { role: MatchParticipantRole.AWAY },
  });

  const homeSnapshotId = makeDeterministicUuid("snap0001", 1);
  await db.matchLineupSnapshot.upsert({
    where: { matchId_teamId_version: { matchId: scheduledMatch.id, teamId: team5.id, version: 1 } },
    create: {
      id: homeSnapshotId,
      matchId: scheduledMatch.id,
      teamId: team5.id,
      formationCode: "2-3-1",
      submittedById: captain5.id,
      version: 1,
      isCurrent: true,
    },
    update: { isCurrent: true },
  });

  for (let s = 0; s < 7; s++) {
    const player = allPlayersByTeam[4]!.players[s]!;
    const template = positionTemplates[s]!;
    await db.matchLineupPlayer.upsert({
      where: { snapshotId_userId: { snapshotId: homeSnapshotId, userId: player.id } },
      create: {
        id: makeDeterministicUuid("lineup_p", 100 + s + 1),
        snapshotId: homeSnapshotId,
        userId: player.id,
        displayName: player.name,
        primaryPosition: template.pos,
        positionCode: template.code,
        sortOrder: s + 1,
      },
      update: {
        displayName: player.name,
        primaryPosition: template.pos,
        positionCode: template.code,
        sortOrder: s + 1,
      },
    });
  }

  const awaySnapshotId = makeDeterministicUuid("snap0001", 2);
  await db.matchLineupSnapshot.upsert({
    where: { matchId_teamId_version: { matchId: scheduledMatch.id, teamId: team6.id, version: 1 } },
    create: {
      id: awaySnapshotId,
      matchId: scheduledMatch.id,
      teamId: team6.id,
      formationCode: "2-3-1",
      submittedById: captain6.id,
      version: 1,
      isCurrent: true,
    },
    update: { isCurrent: true },
  });

  for (let s = 0; s < 7; s++) {
    const player = allPlayersByTeam[5]!.players[s]!;
    const template = positionTemplates[s]!;
    await db.matchLineupPlayer.upsert({
      where: { snapshotId_userId: { snapshotId: awaySnapshotId, userId: player.id } },
      create: {
        id: makeDeterministicUuid("lineup_p", 200 + s + 1),
        snapshotId: awaySnapshotId,
        userId: player.id,
        displayName: player.name,
        primaryPosition: template.pos,
        positionCode: template.code,
        sortOrder: s + 1,
      },
      update: {
        displayName: player.name,
        primaryPosition: template.pos,
        positionCode: template.code,
        sortOrder: s + 1,
      },
    });
  }

  // Scenario 5: Resolved History Examples
  // Example A: Completed & Verified competitive match (Team 1 vs Team 2) 5 days ago
  const t1PastAvailId = makeDeterministicUuid("avail001", 8);
  const t2PastAvailId = makeDeterministicUuid("avail001", 9);

  await db.teamAvailability.upsert({
    where: { id: t1PastAvailId },
    create: {
      id: t1PastAvailId,
      teamId: team1.id,
      createdById: captain1.id,
      startAt: subDays(5, 18, 0),
      endAt: subDays(5, 20, 0),
      format: MatchFormat.SEVEN_A_SIDE,
      originLat: ALGIERS_DISTRICTS[0]!.lat,
      originLng: ALGIERS_DISTRICTS[0]!.lng,
      radiusKm: 10,
      status: AvailabilityStatus.MATCHED,
      matchedAt: subDays(6, 10, 0),
      expiresAt: subDays(5, 17, 0),
    },
    update: { status: AvailabilityStatus.MATCHED },
  });

  await db.teamAvailability.upsert({
    where: { id: t2PastAvailId },
    create: {
      id: t2PastAvailId,
      teamId: team2.id,
      createdById: captain2.id,
      startAt: subDays(5, 18, 0),
      endAt: subDays(5, 20, 0),
      format: MatchFormat.SEVEN_A_SIDE,
      originLat: ALGIERS_DISTRICTS[1]!.lat,
      originLng: ALGIERS_DISTRICTS[1]!.lng,
      radiusKm: 10,
      status: AvailabilityStatus.MATCHED,
      matchedAt: subDays(6, 10, 0),
      expiresAt: subDays(5, 17, 0),
    },
    update: { status: AvailabilityStatus.MATCHED },
  });

  const pastChallengeId = makeDeterministicUuid("chlng001", 4);
  await db.matchChallenge.upsert({
    where: { id: pastChallengeId },
    create: {
      id: pastChallengeId,
      challengerTeamId: team1.id,
      opponentTeamId: team2.id,
      challengerAvailabilityId: t1PastAvailId,
      opponentAvailabilityId: t2PastAvailId,
      organizerUserId: captain1.id,
      format: MatchFormat.SEVEN_A_SIDE,
      startAt: subDays(5, 18, 0),
      endAt: subDays(5, 19, 30),
      originLat: 36.7500,
      originLng: 3.0500,
      radiusKm: 10,
      responseDeadline: subDays(6, 12, 0),
      bookingDeadline: subDays(5, 12, 0),
      status: ChallengeStatus.ACCEPTED,
      respondedAt: subDays(6, 10, 0),
    },
    update: { status: ChallengeStatus.ACCEPTED },
  });

  const pastBookingId = makeDeterministicUuid("book0001", 3);
  await db.booking.upsert({
    where: { id: pastBookingId },
    create: {
      id: pastBookingId,
      pitchId: pitch1.id, // Stade Hydra
      challengeId: pastChallengeId,
      organizerUserId: captain1.id,
      challengerTeamId: team1.id,
      opponentTeamId: team2.id,
      startAt: subDays(5, 18, 0),
      endAt: subDays(5, 19, 30),
      priceAmountMinor: pitchConfigs[0]!.priceMinor * 1.5,
      currency: "DZD",
      status: BookingStatus.CONFIRMED,
      paymentStatus: OfflinePaymentStatus.PAID_AT_VENUE,
      confirmedAt: subDays(6, 14, 0),
      ownerResponseDeadline: subDays(6, 18, 0),
    },
    update: { status: BookingStatus.CONFIRMED, paymentStatus: OfflinePaymentStatus.PAID_AT_VENUE },
  });

  const pastMatchId = makeDeterministicUuid("match001", 2);
  const pastMatch = await db.match.upsert({
    where: { bookingId: pastBookingId },
    create: {
      id: pastMatchId,
      bookingId: pastBookingId,
      homeTeamId: team1.id,
      awayTeamId: team2.id,
      homeCaptainId: captain1.id,
      awayCaptainId: captain2.id,
      pitchOwnerId: pitch1.ownerId,
      startAt: subDays(5, 18, 0),
      endAt: subDays(5, 19, 30),
      format: MatchFormat.SEVEN_A_SIDE,
      status: MatchStatus.VERIFIED,
    },
    update: { status: MatchStatus.VERIFIED },
  });

  await db.matchParticipant.upsert({
    where: { matchId_teamId: { matchId: pastMatch.id, teamId: team1.id } },
    create: {
      id: makeDeterministicUuid("part0001", 3),
      matchId: pastMatch.id,
      teamId: team1.id,
      captainId: captain1.id,
      role: MatchParticipantRole.HOME,
    },
    update: { role: MatchParticipantRole.HOME },
  });

  await db.matchParticipant.upsert({
    where: { matchId_teamId: { matchId: pastMatch.id, teamId: team2.id } },
    create: {
      id: makeDeterministicUuid("part0001", 4),
      matchId: pastMatch.id,
      teamId: team2.id,
      captainId: captain2.id,
      role: MatchParticipantRole.AWAY,
    },
    update: { role: MatchParticipantRole.AWAY },
  });

  await db.matchResultSubmission.upsert({
    where: { matchId_role: { matchId: pastMatch.id, role: MatchResultSubmitterRole.HOME_CAPTAIN } },
    create: {
      id: makeDeterministicUuid("subm0001", 1),
      matchId: pastMatch.id,
      submitterUserId: captain1.id,
      role: MatchResultSubmitterRole.HOME_CAPTAIN,
      homeScore: 3,
      awayScore: 2,
      submittedAt: subDays(5, 20, 0),
    },
    update: { homeScore: 3, awayScore: 2 },
  });

  await db.matchResultSubmission.upsert({
    where: { matchId_role: { matchId: pastMatch.id, role: MatchResultSubmitterRole.AWAY_CAPTAIN } },
    create: {
      id: makeDeterministicUuid("subm0001", 2),
      matchId: pastMatch.id,
      submitterUserId: captain2.id,
      role: MatchResultSubmitterRole.AWAY_CAPTAIN,
      homeScore: 3,
      awayScore: 2,
      submittedAt: subDays(5, 20, 5),
    },
    update: { homeScore: 3, awayScore: 2 },
  });

  await db.matchResultSubmission.upsert({
    where: { matchId_role: { matchId: pastMatch.id, role: MatchResultSubmitterRole.PITCH_OWNER } },
    create: {
      id: makeDeterministicUuid("subm0001", 3),
      matchId: pastMatch.id,
      submitterUserId: pitch1.ownerId,
      role: MatchResultSubmitterRole.PITCH_OWNER,
      homeScore: 3,
      awayScore: 2,
      submittedAt: subDays(5, 20, 10),
    },
    update: { homeScore: 3, awayScore: 2 },
  });

  await db.matchResult.upsert({
    where: { matchId: pastMatch.id },
    create: {
      id: makeDeterministicUuid("mres0001", 1),
      matchId: pastMatch.id,
      homeScore: 3,
      awayScore: 2,
      verificationMethod: ResultVerificationMethod.UNANIMOUS,
      verifiedAt: subDays(5, 20, 15),
      verifiedById: pitch1.ownerId,
      ratingAppliedAt: subDays(5, 20, 15),
    },
    update: {
      homeScore: 3,
      awayScore: 2,
      verificationMethod: ResultVerificationMethod.UNANIMOUS,
    },
  });

  await db.ratingHistory.upsert({
    where: { matchId_teamId: { matchId: pastMatch.id, teamId: team1.id } },
    create: {
      id: makeDeterministicUuid("rhist001", 1),
      matchId: pastMatch.id,
      teamId: team1.id,
      opponentTeamId: team2.id,
      ratingBefore: 1405,
      expectedScore: new Prisma.Decimal("0.5500"),
      actualScore: new Prisma.Decimal("1.0000"),
      ratingChange: 15,
      ratingAfter: 1420,
      createdAt: subDays(5, 20, 15),
    },
    update: {
      ratingBefore: 1405,
      ratingAfter: 1420,
      ratingChange: 15,
    },
  });

  await db.ratingHistory.upsert({
    where: { matchId_teamId: { matchId: pastMatch.id, teamId: team2.id } },
    create: {
      id: makeDeterministicUuid("rhist001", 2),
      matchId: pastMatch.id,
      teamId: team2.id,
      opponentTeamId: team1.id,
      ratingBefore: 1365,
      expectedScore: new Prisma.Decimal("0.4500"),
      actualScore: new Prisma.Decimal("0.0000"),
      ratingChange: -15,
      ratingAfter: 1350,
      createdAt: subDays(5, 20, 15),
    },
    update: {
      ratingBefore: 1365,
      ratingAfter: 1350,
      ratingChange: -15,
    },
  });

  const report1Id = makeDeterministicUuid("report01", 1);
  await db.bookingOutcomeReport.upsert({
    where: { bookingId: pastBookingId },
    create: {
      id: report1Id,
      bookingId: pastBookingId,
      ownerId: pitch1.ownerId,
      reportedAt: subDays(5, 20, 0),
      notes: "Clean competitive match, both teams arrived on time.",
    },
    update: {
      reportedAt: subDays(5, 20, 0),
      notes: "Clean competitive match, both teams arrived on time.",
    },
  });

  await db.bookingTeamOutcome.upsert({
    where: { bookingId_teamId: { bookingId: pastBookingId, teamId: team1.id } },
    create: {
      id: makeDeterministicUuid("tout0001", 1),
      reportId: report1Id,
      bookingId: pastBookingId,
      teamId: team1.id,
      type: BookingTeamOutcomeType.COMPLETED,
      state: BookingTeamOutcomeState.RESOLVED,
      responseDeadline: subDays(4, 20, 0),
      finalizedAt: subDays(5, 20, 15),
    },
    update: {
      type: BookingTeamOutcomeType.COMPLETED,
      state: BookingTeamOutcomeState.RESOLVED,
    },
  });

  await db.bookingTeamOutcome.upsert({
    where: { bookingId_teamId: { bookingId: pastBookingId, teamId: team2.id } },
    create: {
      id: makeDeterministicUuid("tout0001", 2),
      reportId: report1Id,
      bookingId: pastBookingId,
      teamId: team2.id,
      type: BookingTeamOutcomeType.COMPLETED,
      state: BookingTeamOutcomeState.RESOLVED,
      responseDeadline: subDays(4, 20, 0),
      finalizedAt: subDays(5, 20, 15),
    },
    update: {
      type: BookingTeamOutcomeType.COMPLETED,
      state: BookingTeamOutcomeState.RESOLVED,
    },
  });

  // Example B: Resolved No-Show Match 8 days ago (Team 4 Cheraga vs Team 9 El Biar [AT_RISK])
  const t4PastAvailId = makeDeterministicUuid("avail001", 10);
  const t9PastAvailId = makeDeterministicUuid("avail001", 11);

  await db.teamAvailability.upsert({
    where: { id: t4PastAvailId },
    create: {
      id: t4PastAvailId,
      teamId: team4.id,
      createdById: captain4.id,
      startAt: subDays(8, 18, 0),
      endAt: subDays(8, 20, 0),
      format: MatchFormat.SEVEN_A_SIDE,
      originLat: ALGIERS_DISTRICTS[3]!.lat,
      originLng: ALGIERS_DISTRICTS[3]!.lng,
      radiusKm: 10,
      status: AvailabilityStatus.MATCHED,
      matchedAt: subDays(9, 10, 0),
      expiresAt: subDays(8, 17, 0),
    },
    update: { status: AvailabilityStatus.MATCHED },
  });

  await db.teamAvailability.upsert({
    where: { id: t9PastAvailId },
    create: {
      id: t9PastAvailId,
      teamId: team9.id,
      createdById: captain9.id,
      startAt: subDays(8, 18, 0),
      endAt: subDays(8, 20, 0),
      format: MatchFormat.SEVEN_A_SIDE,
      originLat: ALGIERS_DISTRICTS[8]!.lat,
      originLng: ALGIERS_DISTRICTS[8]!.lng,
      radiusKm: 10,
      status: AvailabilityStatus.MATCHED,
      matchedAt: subDays(9, 10, 0),
      expiresAt: subDays(8, 17, 0),
    },
    update: { status: AvailabilityStatus.MATCHED },
  });

  const noShowChallengeId = makeDeterministicUuid("chlng001", 5);
  await db.matchChallenge.upsert({
    where: { id: noShowChallengeId },
    create: {
      id: noShowChallengeId,
      challengerTeamId: team4.id,
      opponentTeamId: team9.id,
      challengerAvailabilityId: t4PastAvailId,
      opponentAvailabilityId: t9PastAvailId,
      organizerUserId: captain4.id,
      format: MatchFormat.SEVEN_A_SIDE,
      startAt: subDays(8, 18, 0),
      endAt: subDays(8, 19, 30),
      originLat: 36.7500,
      originLng: 2.9800,
      radiusKm: 10,
      responseDeadline: subDays(9, 12, 0),
      bookingDeadline: subDays(8, 12, 0),
      status: ChallengeStatus.ACCEPTED,
      respondedAt: subDays(9, 10, 0),
    },
    update: { status: ChallengeStatus.ACCEPTED },
  });

  const noShowBookingId = makeDeterministicUuid("book0001", 4);
  await db.booking.upsert({
    where: { id: noShowBookingId },
    create: {
      id: noShowBookingId,
      pitchId: pitch4.id, // Dely Ibrahim Sport Park (Owner 4)
      challengeId: noShowChallengeId,
      organizerUserId: captain4.id,
      challengerTeamId: team4.id,
      opponentTeamId: team9.id,
      startAt: subDays(8, 18, 0),
      endAt: subDays(8, 19, 30),
      priceAmountMinor: pitchConfigs[3]!.priceMinor * 1.5,
      currency: "DZD",
      status: BookingStatus.CONFIRMED,
      paymentStatus: OfflinePaymentStatus.UNPAID,
      confirmedAt: subDays(9, 14, 0),
      ownerResponseDeadline: subDays(9, 18, 0),
    },
    update: { status: BookingStatus.CONFIRMED },
  });

  const noShowMatchId = makeDeterministicUuid("match001", 3);
  await db.match.upsert({
    where: { bookingId: noShowBookingId },
    create: {
      id: noShowMatchId,
      bookingId: noShowBookingId,
      homeTeamId: team4.id,
      awayTeamId: team9.id,
      homeCaptainId: captain4.id,
      awayCaptainId: captain9.id,
      pitchOwnerId: pitch4.ownerId,
      startAt: subDays(8, 18, 0),
      endAt: subDays(8, 19, 30),
      format: MatchFormat.SEVEN_A_SIDE,
      status: MatchStatus.NO_SHOW,
    },
    update: { status: MatchStatus.NO_SHOW },
  });

  const report2Id = makeDeterministicUuid("report01", 2);
  await db.bookingOutcomeReport.upsert({
    where: { bookingId: noShowBookingId },
    create: {
      id: report2Id,
      bookingId: noShowBookingId,
      ownerId: pitch4.ownerId,
      reportedAt: subDays(8, 20, 0),
      notes: "Team El Biar failed to show up without prior notification. Cheraga was present.",
    },
    update: {
      reportedAt: subDays(8, 20, 0),
      notes: "Team El Biar failed to show up without prior notification. Cheraga was present.",
    },
  });

  await db.bookingTeamOutcome.upsert({
    where: { bookingId_teamId: { bookingId: noShowBookingId, teamId: team4.id } },
    create: {
      id: makeDeterministicUuid("tout0001", 3),
      reportId: report2Id,
      bookingId: noShowBookingId,
      teamId: team4.id,
      type: BookingTeamOutcomeType.COMPLETED,
      state: BookingTeamOutcomeState.RESOLVED,
      responseDeadline: subDays(7, 20, 0),
      finalizedAt: subDays(8, 20, 0),
    },
    update: {
      type: BookingTeamOutcomeType.COMPLETED,
      state: BookingTeamOutcomeState.RESOLVED,
    },
  });

  await db.bookingTeamOutcome.upsert({
    where: { bookingId_teamId: { bookingId: noShowBookingId, teamId: team9.id } },
    create: {
      id: makeDeterministicUuid("tout0001", 4),
      reportId: report2Id,
      bookingId: noShowBookingId,
      teamId: team9.id,
      type: BookingTeamOutcomeType.NO_SHOW,
      state: BookingTeamOutcomeState.RESOLVED,
      responseDeadline: subDays(7, 20, 0),
      finalizedAt: subDays(8, 20, 0),
    },
    update: {
      type: BookingTeamOutcomeType.NO_SHOW,
      state: BookingTeamOutcomeState.RESOLVED,
    },
  });

  // Record counts for verification
  const [
    userCount,
    pitchCount,
    ruleCount,
    teamCount,
    membershipCount,
    ratingCount,
    reliabilityCount,
    lineupCount,
    slotCount,
    availCount,
    challengeCount,
    bookingCount,
    matchCount,
    participantCount,
    snapshotCount,
    snapshotPlayerCount,
    submissionCount,
    resultCount,
    ratingHistoryCount,
    reportCount,
    teamOutcomeCount,
  ] = await Promise.all([
    db.user.count(),
    db.pitch.count(),
    db.pitchAvailabilityRule.count(),
    db.team.count(),
    db.teamMembership.count(),
    db.teamRating.count(),
    db.teamReliability.count(),
    db.teamLineup.count(),
    db.teamLineupSlot.count(),
    db.teamAvailability.count(),
    db.matchChallenge.count(),
    db.booking.count(),
    db.match.count(),
    db.matchParticipant.count(),
    db.matchLineupSnapshot.count(),
    db.matchLineupPlayer.count(),
    db.matchResultSubmission.count(),
    db.matchResult.count(),
    db.ratingHistory.count(),
    db.bookingOutcomeReport.count(),
    db.bookingTeamOutcome.count(),
  ]);

  const summary = {
    users: userCount,
    pitchOwners: 5,
    players: 96,
    admins: 1,
    pitches: pitchCount,
    pitchAvailabilityRules: ruleCount,
    teams: teamCount,
    teamMemberships: membershipCount,
    teamRatings: ratingCount,
    teamReliabilities: reliabilityCount,
    teamLineups: lineupCount,
    teamLineupSlots: slotCount,
    teamAvailabilities: availCount,
    matchChallenges: challengeCount,
    bookings: bookingCount,
    matches: matchCount,
    matchParticipants: participantCount,
    matchLineupSnapshots: snapshotCount,
    matchLineupPlayers: snapshotPlayerCount,
    matchResultSubmissions: submissionCount,
    matchResults: resultCount,
    ratingHistories: ratingHistoryCount,
    bookingOutcomeReports: reportCount,
    bookingTeamOutcomes: teamOutcomeCount,
  };

  console.info("--- Seed Completed Successfully ---");
  console.info(`Default Development Password: ${DEV_PASSWORD}`);
  console.table(summary);

  return summary;
}
