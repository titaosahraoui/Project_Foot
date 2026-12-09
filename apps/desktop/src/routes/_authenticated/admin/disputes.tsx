import { createFileRoute } from "@tanstack/react-router";
import { AdminDisputesView } from "@/views/AdminDisputesView";

export const Route = createFileRoute("/_authenticated/admin/disputes")({
  component: AdminDisputesView,
});
