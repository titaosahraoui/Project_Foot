import { createFileRoute } from "@tanstack/react-router";
import { PitchOwnersView } from "@/views/PitchOwnersView";

export const Route = createFileRoute("/_authenticated/admin/pitch-owners/")({
  component: PitchOwnersView,
});
