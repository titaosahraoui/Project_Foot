import type { City, MatchFormat, PitchSurface, PlayerPosition, SkillLevel } from "@prisma/client";

/**
 * The static description of the development world: who exists, what the Pitches offer and
 * which matches were played. `seed.ts` turns this into rows. Nothing here touches the database.
 * The account list is mirrored for humans in docs/seed-accounts.md.
 */

export const SEED_PASSWORD = "password123";
export const SEED_EMAIL_DOMAIN = "footconnect.local";
export const STARTING_RATING = 1000;
export const SEED_FORMAT: MatchFormat = "FIVE_A_SIDE";

export const seedEmail = (local: string) => `${local}@${SEED_EMAIL_DOMAIN}`;

export const TEAM_KEYS = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k", "l", "m", "n"] as const;
export type TeamKey = (typeof TEAM_KEYS)[number];
export const CORE_TEAM_KEYS: readonly TeamKey[] = ["a", "b"];
/** The Teams outside Algiers: two in Oran, then two in Blida. */
export const CITY_TEAM_KEYS: readonly TeamKey[] = ["j", "k", "l", "m"];

export interface SeedTeam {
  key: TeamKey;
  name: string;
  /** The home city. */
  city: City;
  district: string;
  lat: number;
  lng: number;
  skillLevel: SkillLevel;
  /** New accounts. The first is the Captain, the first five are the saved Lineup. */
  players: readonly string[];
  /** For a Team made of other Teams' Players: whose, and their place there. The first is the Captain. */
  borrowed?: readonly (readonly [TeamKey, number])[];
}

export const SEED_TEAMS: readonly SeedTeam[] = [
  {
    key: "a",
    name: "Atlas Hydra FC",
    city: "ALGIERS",
    district: "Hydra",
    lat: 36.7436,
    lng: 3.0425,
    skillLevel: "ADVANCED",
    players: ["Yacine Belkacem", "Riad Mansouri", "Sofiane Cherif", "Amine Zerrouki", "Walid Hamdi"],
  },
  {
    key: "b",
    name: "Casbah United",
    city: "ALGIERS",
    district: "Casbah",
    lat: 36.7845,
    lng: 3.0592,
    skillLevel: "ADVANCED",
    players: ["Mehdi Boudiaf", "Anis Khelifi", "Nassim Ferhat", "Lotfi Saadi", "Ilyes Messaoud", "Badis Cherfaoui"],
  },
  {
    key: "c",
    name: "Kouba Stars",
    city: "ALGIERS",
    district: "Kouba",
    lat: 36.7275,
    lng: 3.0845,
    skillLevel: "INTERMEDIATE",
    players: ["Rachid Taleb", "Fares Benamar", "Hichem Lounis", "Djamel Aissaoui", "Zakaria Guerfi"],
  },
  {
    key: "d",
    name: "Cheraga United",
    city: "ALGIERS",
    district: "Cheraga",
    lat: 36.767,
    lng: 2.955,
    skillLevel: "INTERMEDIATE",
    players: ["Tarek Bensalem", "Mourad Slimani", "Aymen Rahmani", "Bilal Kaci", "Khaled Ouali"],
  },
  {
    key: "e",
    name: "El Biar Sporting",
    city: "ALGIERS",
    district: "El Biar",
    lat: 36.7682,
    lng: 3.0312,
    skillLevel: "INTERMEDIATE",
    players: ["Hamza Brahimi", "Nabil Chaouch", "Oussama Meziane", "Adel Yahiaoui", "Samy Boukhari"],
  },
  {
    key: "f",
    name: "Bab El Oued FC",
    city: "ALGIERS",
    district: "Bab El Oued",
    lat: 36.7905,
    lng: 3.0538,
    skillLevel: "ADVANCED",
    players: ["Farid Amrani", "Malik Hadj", "Reda Belaid", "Sid Ali Mokrani", "Younes Touati"],
  },
  {
    key: "g",
    name: "Ben Aknoun Tigers",
    city: "ALGIERS",
    district: "Ben Aknoun",
    lat: 36.7565,
    lng: 3.0125,
    skillLevel: "BEGINNER",
    players: ["Omar Larbi", "Salim Djebbar", "Abdelkader Ziani", "Mustapha Kheddar", "Ryad Sahli"],
  },
  {
    // The "new Team" case: no matches, no reliability history.
    key: "h",
    name: "Bir Mourad Rais FC",
    city: "ALGIERS",
    district: "Bir Mourad Rais",
    lat: 36.7325,
    lng: 3.0515,
    skillLevel: "BEGINNER",
    players: ["Ismail Benyoucef", "Toufik Hamidi", "Karim Ait Ali", "Lyes Bouras", "Nadir Fellah"],
  },
  {
    // The "strong new Team" case: no matches of its own, and Players who win with Teams F and C.
    key: "i",
    name: "Algiers Select",
    city: "ALGIERS",
    district: "Algiers Centre",
    lat: 36.7702,
    lng: 3.0581,
    skillLevel: "ADVANCED",
    players: [],
    borrowed: [["f", 1], ["f", 2], ["f", 3], ["c", 1], ["c", 2]],
  },
  {
    key: "j",
    name: "Sidi El Houari FC",
    city: "ORAN",
    district: "Sidi El Houari",
    lat: 35.7052,
    lng: -0.6561,
    skillLevel: "INTERMEDIATE",
    players: ["Houari Belarbi", "Kada Benhamou", "Nour Senouci", "Abdelhak Meddah", "Sofiane Bekkar"],
  },
  {
    key: "k",
    name: "Akid Lotfi Stars",
    city: "ORAN",
    district: "Akid Lotfi",
    lat: 35.7139,
    lng: -0.5925,
    skillLevel: "INTERMEDIATE",
    players: ["Reda Bouchikhi", "Ilyas Hamou", "Zinedine Tahar", "Amir Benyahia", "Walid Kerroum"],
  },
  {
    key: "l",
    name: "Bab Essebt FC",
    city: "BLIDA",
    district: "Bab Essebt",
    lat: 36.4741,
    lng: 2.8247,
    skillLevel: "INTERMEDIATE",
    players: ["Merouane Dahmani", "Hakim Sebti", "Islam Rouabah", "Fouad Zitouni", "Chakib Mahdi"],
  },
  {
    key: "m",
    name: "Ouled Yaich United",
    city: "BLIDA",
    district: "Ouled Yaich",
    lat: 36.4993,
    lng: 2.8602,
    skillLevel: "INTERMEDIATE",
    players: ["Billel Guenane", "Raouf Ameur", "Yanis Laribi", "Seif Boualem", "Mounir Hachemi"],
  },
  {
    // Has only played in tournaments.
    key: "n",
    name: "Birkhadem Athletic",
    city: "ALGIERS",
    district: "Birkhadem",
    lat: 36.715,
    lng: 3.05,
    skillLevel: "INTERMEDIATE",
    players: ["Mahfoud Derradji", "Idir Bouzidi", "Chafik Benali", "Nazim Hocine", "Rabah Tounsi"],
  },
];

/** Profile position for each slot of the 5-a-side formation (GK, LB, RB, CM, ST). */
export const SLOT_POSITIONS: readonly PlayerPosition[] = ["GK", "DEF", "DEF", "MID", "FWD"];

/** A sixth Player covers the last slot. */
export const playerPosition = (index: number): PlayerPosition =>
  SLOT_POSITIONS[Math.min(index, SLOT_POSITIONS.length - 1)]!;

/** `captain.a` for the first Player of Team A, `player.a2` and up for the others. */
export const playerEmail = (team: TeamKey, index: number) =>
  seedEmail(index === 0 ? `captain.${team}` : `player.${team}${index + 1}`);

export const SEED_STAFF = {
  admin: { email: seedEmail("admin"), displayName: "Nadia Benali" },
  owner: { email: seedEmail("owner"), displayName: "Karim Haddad" },
  owner2: { email: seedEmail("owner2"), displayName: "Samir Bouzid" },
  owner3: { email: seedEmail("owner3"), displayName: "Abdelkrim Mansour" },
  owner4: { email: seedEmail("owner4"), displayName: "Leila Ferroukhi" },
} as const;
export type OwnerKey = Exclude<keyof typeof SEED_STAFF, "admin">;

export const PITCH_KEYS = ["hydra", "casbah", "elbiar", "kouba", "oran", "blida"] as const;
export type PitchKey = (typeof PITCH_KEYS)[number];

export interface SeedGameOption {
  format: MatchFormat;
  durationMinutes: number;
  priceDzd: number;
  isActive?: boolean;
}

export interface SeedPitch {
  key: PitchKey;
  owner: OwnerKey;
  name: string;
  description: string;
  address: string;
  city: City;
  lat: number;
  lng: number;
  surface: PitchSurface;
  amenities: string[];
  photoCount: number;
  bufferMinutes: number;
  leadTimeMinutes: number;
  /** Operating Hours, in local time. Days: 0 = Sunday to 6 = Saturday. */
  hours: { days: number[]; from: number; to: number }[];
  gameOptions: SeedGameOption[];
  /** A Pitch Block, in days from today and Algiers local hours. */
  block?: { dayOffset: number; from: number; to: number; reason: string };
}

const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];

export const SEED_PITCHES: readonly SeedPitch[] = [
  {
    // Pitch A: the fully loaded one. Two Formats, two Durations, a Buffer, every amenity.
    key: "hydra",
    owner: "owner",
    name: "Hydra Arena",
    description: "Floodlit artificial turf in the heart of Hydra, with a dividable 7-a-side field.",
    address: "12 Rue Djamel Cherif, Hydra",
    city: "ALGIERS",
    lat: 36.7441,
    lng: 3.0418,
    surface: "ARTIFICIAL_TURF",
    amenities: ["LIGHTING", "CHANGING_ROOMS", "SHOWERS", "PARKING", "CAFE"],
    photoCount: 3,
    bufferMinutes: 15,
    leadTimeMinutes: 120,
    hours: [{ days: EVERY_DAY, from: 9, to: 23 }],
    gameOptions: [
      { format: "FIVE_A_SIDE", durationMinutes: 60, priceDzd: 6000 },
      { format: "FIVE_A_SIDE", durationMinutes: 90, priceDzd: 8500 },
      { format: "SEVEN_A_SIDE", durationMinutes: 60, priceDzd: 8000 },
      { format: "SEVEN_A_SIDE", durationMinutes: 90, priceDzd: 11000 },
    ],
  },
  {
    // Pitch B: the minimal one. One Game Option, no Buffer, a full day of Lead Time, evenings only.
    key: "casbah",
    owner: "owner",
    name: "Casbah Indoor Five",
    description: "Indoor parquet court near the Casbah. Evening sessions only.",
    address: "4 Boulevard de la Victoire, Casbah",
    city: "ALGIERS",
    lat: 36.7839,
    lng: 3.0601,
    surface: "INDOOR_PARQUET",
    amenities: ["LIGHTING", "CHANGING_ROOMS"],
    photoCount: 1,
    bufferMinutes: 0,
    leadTimeMinutes: 1440,
    hours: [{ days: EVERY_DAY, from: 18, to: 23 }],
    gameOptions: [{ format: "FIVE_A_SIDE", durationMinutes: 60, priceDzd: 5000 }],
  },
  {
    // Pitch C: large Formats only, a deactivated Game Option and a Pitch Block next week.
    key: "elbiar",
    owner: "owner",
    name: "El Biar Grass Park",
    description: "Full-size natural grass with a 7-a-side layout. Split weekday and weekend hours.",
    address: "30 Boulevard Bougara, El Biar",
    city: "ALGIERS",
    lat: 36.7689,
    lng: 3.0305,
    surface: "NATURAL_GRASS",
    amenities: ["PARKING", "CHANGING_ROOMS", "SHOWERS"],
    photoCount: 2,
    bufferMinutes: 30,
    leadTimeMinutes: 240,
    hours: [
      { days: [0, 1, 2, 3, 4], from: 16, to: 22 },
      { days: [5, 6], from: 10, to: 20 },
    ],
    gameOptions: [
      { format: "SEVEN_A_SIDE", durationMinutes: 90, priceDzd: 12000 },
      { format: "ELEVEN_A_SIDE", durationMinutes: 90, priceDzd: 20000 },
      { format: "ELEVEN_A_SIDE", durationMinutes: 120, priceDzd: 25000, isActive: false },
    ],
    block: { dayOffset: 7, from: 16, to: 20, reason: "School tournament" },
  },
  {
    // The second owner's only Pitch: used to check that owners cannot see each other's Bookings.
    key: "kouba",
    owner: "owner2",
    name: "Kouba Five Center",
    description: "Neighbourhood 5-a-side turf in Kouba.",
    address: "8 Avenue des Freres Abdeslami, Kouba",
    city: "ALGIERS",
    lat: 36.7281,
    lng: 3.0839,
    surface: "ARTIFICIAL_TURF",
    amenities: ["LIGHTING", "PARKING"],
    photoCount: 1,
    bufferMinutes: 0,
    leadTimeMinutes: 120,
    hours: [{ days: EVERY_DAY, from: 16, to: 23 }],
    gameOptions: [
      { format: "FIVE_A_SIDE", durationMinutes: 60, priceDzd: 4500 },
      { format: "FIVE_A_SIDE", durationMinutes: 90, priceDzd: 6500 },
    ],
  },
  {
    key: "oran",
    owner: "owner3",
    name: "Front de Mer Five",
    description: "Floodlit 5-a-side turf a short walk from the Oran seafront.",
    address: "21 Boulevard de l'ALN, Oran",
    city: "ORAN",
    lat: 35.7049,
    lng: -0.6402,
    surface: "ARTIFICIAL_TURF",
    amenities: ["LIGHTING", "CHANGING_ROOMS", "PARKING"],
    photoCount: 1,
    bufferMinutes: 0,
    leadTimeMinutes: 120,
    hours: [{ days: EVERY_DAY, from: 9, to: 23 }],
    gameOptions: [
      { format: "FIVE_A_SIDE", durationMinutes: 60, priceDzd: 5000 },
      { format: "FIVE_A_SIDE", durationMinutes: 90, priceDzd: 7000 },
    ],
  },
  {
    key: "blida",
    owner: "owner4",
    name: "Mitidja Five",
    description: "5-a-side turf near the centre of Blida.",
    address: "15 Avenue Kritli Mokhtar, Blida",
    city: "BLIDA",
    lat: 36.4768,
    lng: 2.8339,
    surface: "ARTIFICIAL_TURF",
    amenities: ["LIGHTING", "CHANGING_ROOMS", "PARKING"],
    photoCount: 1,
    bufferMinutes: 0,
    leadTimeMinutes: 120,
    hours: [{ days: EVERY_DAY, from: 9, to: 23 }],
    gameOptions: [
      { format: "FIVE_A_SIDE", durationMinutes: 60, priceDzd: 4500 },
      { format: "FIVE_A_SIDE", durationMinutes: 90, priceDzd: 6500 },
    ],
  },
];

export interface SeedFixture {
  daysAgo: number;
  /** Kick-off hour, Algiers local time. */
  hour: number;
  home: TeamKey;
  away: TeamKey;
  homeScore: number;
  awayScore: number;
  pitch: PitchKey;
  durationMinutes: 60 | 90;
  /** One change to a Team's usual five, as places in its list of Players. */
  change?: { team: TeamKey; out: number; in: number };
}

const fx = (
  daysAgo: number,
  hour: number,
  home: TeamKey,
  away: TeamKey,
  homeScore: number,
  awayScore: number,
  pitch: PitchKey,
  durationMinutes: 60 | 90 = 60,
): SeedFixture => ({ daysAgo, hour, home, away, homeScore, awayScore, pitch, durationMinutes });

/** Casbah United's newest Player takes the place of its usual ST. */
const NEW_STRIKER = { team: "b", out: 4, in: 5 } as const;

/** Eight weekly matches between the two core Teams: A wins 3, B wins 2, 3 draws. */
export const CORE_FIXTURES: readonly SeedFixture[] = [
  fx(54, 19, "a", "b", 3, 1, "hydra"),
  fx(47, 19, "b", "a", 2, 2, "casbah"),
  fx(40, 19, "a", "b", 1, 2, "hydra", 90),
  fx(33, 19, "b", "a", 0, 3, "casbah"),
  fx(26, 19, "a", "b", 4, 4, "hydra"),
  fx(19, 19, "b", "a", 3, 2, "casbah"),
  { ...fx(12, 19, "a", "b", 2, 0, "hydra", 90), change: NEW_STRIKER },
  { ...fx(5, 19, "b", "a", 1, 1, "casbah"), change: NEW_STRIKER },
];

/** Verified matches among background Teams C to G. Teams H and I never play. */
export const BACKGROUND_FIXTURES: readonly SeedFixture[] = [
  fx(52, 20, "c", "d", 2, 1, "kouba"),
  fx(50, 17, "e", "f", 0, 0, "hydra"),
  fx(48, 20, "g", "c", 1, 3, "kouba"),
  fx(45, 20, "d", "e", 2, 2, "kouba", 90),
  fx(43, 17, "f", "g", 4, 1, "hydra"),
  fx(41, 20, "c", "e", 3, 0, "kouba"),
  fx(38, 20, "d", "f", 1, 2, "kouba"),
  fx(36, 17, "g", "d", 0, 2, "hydra", 90),
  fx(34, 20, "e", "g", 2, 1, "kouba"),
  fx(31, 20, "f", "c", 1, 1, "kouba"),
  fx(29, 17, "c", "d", 2, 0, "hydra"),
  fx(27, 20, "e", "f", 1, 3, "kouba", 90),
  fx(24, 20, "g", "c", 2, 2, "kouba"),
  fx(22, 17, "d", "e", 3, 1, "hydra"),
  fx(17, 20, "f", "g", 2, 0, "kouba"),
  fx(15, 20, "c", "f", 1, 2, "kouba"),
];

/** Four matches between the two Oran Teams and four between the two Blida Teams: all past Placement. */
export const CITY_FIXTURES: readonly SeedFixture[] = [
  fx(44, 19, "j", "k", 2, 1, "oran"),
  fx(42, 19, "l", "m", 1, 1, "blida"),
  fx(37, 19, "k", "j", 0, 0, "oran"),
  fx(35, 19, "m", "l", 3, 1, "blida"),
  fx(25, 19, "j", "k", 1, 3, "oran", 90),
  fx(23, 19, "l", "m", 2, 0, "blida", 90),
  fx(18, 19, "k", "j", 1, 2, "oran"),
  fx(16, 19, "m", "l", 2, 1, "blida"),
];

/** Reliability blemishes, both on background Teams. Scores are unused. */
export const NO_SHOW_FIXTURE = fx(10, 20, "d", "g", 0, 0, "kouba"); // Team G does not turn up
export const LATE_CANCELLATION_FIXTURE = fx(20, 20, "f", "e", 0, 0, "kouba"); // Team E cancels 3 hours before

/** Requests to the core owner that never became a Booking, for Insights. */
export const LOST_REQUESTS: readonly {
  daysAgo: number;
  hour: number;
  home: TeamKey;
  away: TeamKey;
  pitch: PitchKey;
  answer: "EXPIRED" | "DECLINED";
}[] = [
  { daysAgo: 3, hour: 18, home: "c", away: "e", pitch: "hydra", answer: "EXPIRED" },
  { daysAgo: 9, hour: 21, home: "d", away: "f", pitch: "casbah", answer: "EXPIRED" },
  { daysAgo: 15, hour: 20, home: "g", away: "e", pitch: "hydra", answer: "DECLINED" },
  { daysAgo: 28, hour: 19, home: "f", away: "d", pitch: "casbah", answer: "EXPIRED" },
  { daysAgo: 46, hour: 20, home: "e", away: "c", pitch: "casbah", answer: "DECLINED" },
  { daysAgo: 63, hour: 19, home: "c", away: "g", pitch: "hydra", answer: "EXPIRED" },
];
