import { createFileRoute } from "@tanstack/react-router";
import { RequestsView } from "@/views/RequestsView";

export const Route = createFileRoute("/_authenticated/requests/")({
  component: RequestsView,
});
