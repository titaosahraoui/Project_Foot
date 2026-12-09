import { createFileRoute } from "@tanstack/react-router";
import { NewPitchView } from "@/views/NewPitchView";

export const Route = createFileRoute("/_authenticated/pitches/new")({
  component: NewPitchView,
});
