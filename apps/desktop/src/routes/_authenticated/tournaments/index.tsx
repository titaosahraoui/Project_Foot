import { createFileRoute } from "@tanstack/react-router";
import { TournamentsView } from "@/views/TournamentsView";

export const Route = createFileRoute("/_authenticated/tournaments/")({
  component: TournamentsView,
});
