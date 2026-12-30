import { createFileRoute } from "@tanstack/react-router";
import { NewTournamentView } from "@/views/NewTournamentView";

export const Route = createFileRoute("/_authenticated/tournaments/new")({
  component: NewTournamentView,
});
