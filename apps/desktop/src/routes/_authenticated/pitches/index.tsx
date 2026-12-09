import { createFileRoute } from "@tanstack/react-router";
import { PitchesView } from "@/views/PitchesView";

export const Route = createFileRoute("/_authenticated/pitches/")({
  component: PitchesView,
});
