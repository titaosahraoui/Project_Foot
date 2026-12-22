import type { Spot } from "./pitch";

/** Everyone on the Pitch: 11 home, 11 away, and the referee. A person is their index in `PEOPLE`. */
export type Person = {
  side: "home" | "away" | "referee";
  keeper: boolean;
  /** Where they stand in the Team's shape when the ball is on the centre spot. */
  base: Spot;
  /** Where they wait for kick-off, in their own half. */
  kickOff: Spot;
  shirt: number;
  /** Which of the eight faces they have. */
  face: number;
};

/** Named so the script of the match reads as football. */
export const HOME = {
  keeper: 0,
  rightBack: 1,
  rightCentreBack: 2,
  leftCentreBack: 3,
  leftBack: 4,
  anchor: 5,
  rightMid: 6,
  leftMid: 7,
  rightWing: 8,
  striker: 9,
  leftWing: 10,
} as const;

/** The away player in the same position, seen from their own goal. */
export const away = (home: number): number => home + 11;

export const REFEREE = 22;

/** 4-3-3, for a Team attacking +x: its right is +z. */
const SHAPE: readonly {
  base: Spot;
  kickOff: Spot;
  shirt: number;
  face: number;
}[] = [
  { base: { x: -48, z: 0 }, kickOff: { x: -49, z: 0 }, shirt: 1, face: 1 },
  { base: { x: -26, z: 23 }, kickOff: { x: -24, z: 21 }, shirt: 2, face: 2 },
  { base: { x: -31, z: 8 }, kickOff: { x: -29, z: 7.5 }, shirt: 5, face: 3 },
  { base: { x: -31, z: -8 }, kickOff: { x: -29, z: -7.5 }, shirt: 4, face: 0 },
  { base: { x: -26, z: -23 }, kickOff: { x: -24, z: -21 }, shirt: 3, face: 5 },
  { base: { x: -16, z: 0 }, kickOff: { x: -13, z: -2 }, shirt: 6, face: 4 },
  { base: { x: -7, z: 12 }, kickOff: { x: -8.5, z: 11 }, shirt: 8, face: 6 },
  { base: { x: -7, z: -12 }, kickOff: { x: -8.5, z: -11 }, shirt: 7, face: 7 },
  { base: { x: 9, z: 24 }, kickOff: { x: -1.6, z: 21 }, shirt: 11, face: 0 },
  // Takes the kick-off: just over halfway, facing back towards the anchor.
  { base: { x: 13, z: 1 }, kickOff: { x: 0.42, z: 0.14 }, shirt: 9, face: 2 },
  { base: { x: 9, z: -24 }, kickOff: { x: -1.6, z: -21 }, shirt: 10, face: 3 },
];

/** The away Team is the same shape turned round, held outside the centre circle at kick-off. */
function mirrored({ x, z }: Spot): Spot {
  return { x: -x, z: -z };
}

export const PEOPLE: readonly Person[] = [
  ...SHAPE.map((person, index): Person => ({
    ...person,
    side: "home",
    keeper: index === 0,
  })),
  ...SHAPE.map(({ base, kickOff, shirt, face }, index): Person => ({
    side: "away",
    keeper: index === 0,
    base: mirrored(base),
    kickOff: index === HOME.striker ? { x: 9.8, z: 1.5 } : mirrored(kickOff),
    shirt: shirt + (index > 0 ? 11 : 0),
    face: (face + 4) % 8,
  })),
  {
    side: "referee",
    keeper: false,
    base: { x: -4, z: 7 },
    kickOff: { x: 3.4, z: 7.6 },
    shirt: 0,
    face: 1,
  },
];
