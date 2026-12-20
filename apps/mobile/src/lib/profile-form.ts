import {
  avatarUrlSchema,
  updateProfileSchema,
  type PlayerPosition,
  type SkillLevel,
  type UpdateProfileInput,
} from "@footconnect/shared";
import { displayNameProblem } from "./auth-forms";
import type { FieldProblem, FormCheck } from "./form-problems";

/** The longest "About you" the API accepts. */
export const BIO_MAX = 500;

/** A coordinate typed as text: empty, a number within its range, or a problem. */
function coordinate(
  text: string,
  name: "latitude" | "longitude",
  limit: number,
): { value: number | null } | { problem: string } {
  const trimmed = text.trim();
  if (trimmed === "") return { value: null };
  const n = Number(trimmed);
  if (!Number.isFinite(n) || Math.abs(n) > limit) return { problem: `Enter a ${name} from -${limit} to ${limit}.` };
  return { value: n };
}

/**
 * The profile form's values, checked in the order of its fields: name, position, skill
 * level, bio, picture, then the area as latitude and longitude. An empty optional field
 * clears its value.
 */
export function checkProfile(v: {
  displayName: string;
  bio: string;
  position?: PlayerPosition | null;
  skillLevel?: SkillLevel | null;
  avatarUrl?: string;
  latitude?: string;
  longitude?: string;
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

  const lat = coordinate(v.latitude ?? "", "latitude", 90);
  const lng = coordinate(v.longitude ?? "", "longitude", 180);
  if ("problem" in lat) problems.push({ field: "latitude", message: lat.problem });
  if ("problem" in lng) problems.push({ field: "longitude", message: lng.problem });
  if ("value" in lat && "value" in lng) {
    if (lat.value === null && lng.value !== null) {
      problems.push({ field: "latitude", message: "Enter a latitude, or clear the longitude." });
    } else if (lat.value !== null && lng.value === null) {
      problems.push({ field: "longitude", message: "Enter a longitude, or clear the latitude." });
    }
  }

  if (problems.length > 0) return { ok: false, problems };
  return {
    ok: true,
    input: updateProfileSchema.parse({
      displayName: v.displayName.trim(),
      position: v.position ?? null,
      skillLevel: v.skillLevel ?? null,
      bio: bio === "" ? null : bio,
      avatarUrl: avatarUrl === "" ? null : avatarUrl,
      lat: "value" in lat ? lat.value : null,
      lng: "value" in lng ? lng.value : null,
    }),
  };
}
