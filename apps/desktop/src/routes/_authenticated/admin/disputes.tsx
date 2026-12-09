import { createFileRoute } from "@tanstack/react-router";
import { PortPendingView } from "@/views/PortPendingView";

export const Route = createFileRoute("/_authenticated/admin/disputes")({
  component: () => <PortPendingView title="Disputes" issue={128} nested />,
});
