/** Pure profile-completeness rule: which fields are missing, and whether matchmaking is blocked. */

export interface ProfileCompletenessInput {
  position: string | null;
  skillLevel: string | null;
  bio: string | null;
  lat: number | null;
  lng: number | null;
}

export interface ProfileCompleteness {
  missing: string[];
  isComplete: boolean;
  /** Matchmaking needs a location. */
  matchmakingBlocked: boolean;
  percent: number;
  message: string | null;
}

const TRACKED_FIELDS = 4;

export function getProfileCompleteness(p: ProfileCompletenessInput & { displayName?: string }): ProfileCompleteness {
  const missing: string[] = [];
  if (!p.position) missing.push("position");
  if (!p.skillLevel) missing.push("skill level");
  if (!p.bio?.trim()) missing.push("bio");
  const matchmakingBlocked = p.lat === null || p.lng === null;
  if (matchmakingBlocked) missing.push("location");

  const percent = Math.round(((TRACKED_FIELDS - missing.length) / TRACKED_FIELDS) * 100);
  const message =
    missing.length === 0
      ? null
      : `Add your ${missing.join(", ")}.` +
        (matchmakingBlocked ? " Location is needed for matchmaking." : "");

  return { missing, isComplete: missing.length === 0, matchmakingBlocked, percent, message };
}
