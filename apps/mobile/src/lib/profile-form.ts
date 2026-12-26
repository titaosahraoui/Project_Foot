import {
  avatarUrlSchema,
  updateProfileSchema,
  type City,
  type Coordinates,
  type PlayerPosition,
  type SkillLevel,
  type UpdateProfileInput,
} from "@footconnect/shared";
import { displayNameProblem } from "./auth-forms";
import type { FieldProblem, FormCheck } from "./form-problems";
import { citiesChange, locationInput, NO_CITY_PROBLEM } from "./where-you-play";

/** The longest "About you" the API accepts. */
export const BIO_MAX = 500;

/**
 * The profile form's values, checked in the order of its fields: name, position, skill
 * level, bio, picture, then the cities. An empty optional field clears its value. Cities and
 * the location are sent only when they changed, so a Player who hasn't said where they play can
 * still save the rest.
 */
export function checkProfile(v: {
  displayName: string;
  bio: string;
  position?: PlayerPosition | null;
  skillLevel?: SkillLevel | null;
  avatarUrl?: string;
  savedCities?: readonly City[];
  /** The cities chosen, or undefined while the tiles are untouched. */
  cities?: readonly City[];
  /** A location found since the form opened, null for one removed, undefined for no change. */
  location?: Coordinates | null;
}): FormCheck<UpdateProfileInput> {
  const problems: FieldProblem[] = [];

  const name = displayNameProblem(v.displayName);
  if (name) problems.push({ field: "displayName", message: name });

  const bio = v.bio.trim();
  if (bio.length > BIO_MAX) problems.push({ field: "bio", message: `Use ${BIO_MAX} characters or fewer.` });

  const avatarUrl = (v.avatarUrl ?? "").trim();
  if (avatarUrl !== "" && !avatarUrlSchema.safeParse(avatarUrl).success) {
    problems.push({ field: "avatarUrl", message: "Enter a picture link that starts with https://." });
  }

  const cities = citiesChange(v.savedCities ?? [], v.cities);
  if (cities?.length === 0) problems.push(NO_CITY_PROBLEM);

  if (problems.length > 0) return { ok: false, problems };
  return {
    ok: true,
    input: updateProfileSchema.parse({
      displayName: v.displayName.trim(),
      position: v.position ?? null,
      skillLevel: v.skillLevel ?? null,
      bio: bio === "" ? null : bio,
      avatarUrl: avatarUrl === "" ? null : avatarUrl,
      ...(cities ? { cities } : {}),
      ...locationInput(v.location),
    }),
  };
}
