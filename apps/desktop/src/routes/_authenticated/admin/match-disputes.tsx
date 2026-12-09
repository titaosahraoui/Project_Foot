import { createFileRoute } from "@tanstack/react-router";
import { AdminMatchDisputesView } from "@/views/AdminMatchDisputesView";

export const Route = createFileRoute("/_authenticated/admin/match-disputes")({
  component: AdminMatchDisputesView,
});
