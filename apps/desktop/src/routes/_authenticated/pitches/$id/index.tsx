import { createFileRoute } from "@tanstack/react-router";
import { parsePitchSearch } from "@/lib/pitchSearch";
import { PitchDetailView } from "@/views/PitchDetailView";

export const Route = createFileRoute("/_authenticated/pitches/$id/")({
  validateSearch: parsePitchSearch,
  component: PitchDetailView,
});
