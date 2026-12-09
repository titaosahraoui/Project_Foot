import { createFileRoute } from "@tanstack/react-router";
import { MatchFixtureView } from "@/views/MatchFixtureView";

export const Route = createFileRoute("/_authenticated/matches/$id")({
  component: MatchFixtureView,
});
