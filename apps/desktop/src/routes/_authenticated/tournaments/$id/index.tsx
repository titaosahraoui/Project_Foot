import { createFileRoute } from "@tanstack/react-router";
import { parseTournamentSearch } from "@/lib/tournaments";
import { TournamentView } from "@/views/TournamentView";

export const Route = createFileRoute("/_authenticated/tournaments/$id/")({
  validateSearch: parseTournamentSearch,
  component: TournamentView,
});
