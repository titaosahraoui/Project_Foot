/** The Schedule route's search params: the selected Pitch, so a reload or a shared link keeps it. */
export interface ScheduleSearch {
  pitchId?: string;
}

/** `validateSearch` for `/schedule`: keeps `pitchId` only when it is a non-empty string. */
export function parseScheduleSearch(search: Record<string, unknown>): ScheduleSearch {
  return typeof search.pitchId === "string" && search.pitchId !== "" ? { pitchId: search.pitchId } : {};
}

/**
 * The Pitch the Schedule shows: the one chosen on the page, else the URL's, else the first.
 * A chosen or URL Pitch the owner no longer has is skipped. Null when the owner has no Pitches.
 */
export function resolveSchedulePitchId(
  pitches: readonly { id: string }[] | undefined,
  chosenPitchId: string | null | undefined,
  urlPitchId: string | null | undefined,
): string | null {
  const owned = (id: string | null | undefined): id is string => !!id && !!pitches?.some((p) => p.id === id);
  if (owned(chosenPitchId)) return chosenPitchId;
  if (owned(urlPitchId)) return urlPitchId;
  return pitches?.[0]?.id ?? null;
}
