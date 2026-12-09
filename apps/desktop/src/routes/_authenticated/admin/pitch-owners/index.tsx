import { createFileRoute } from "@tanstack/react-router";
import { PortPendingView } from "@/views/PortPendingView";

export const Route = createFileRoute("/_authenticated/admin/pitch-owners/")({
  component: () => <PortPendingView title="Pitch Owners" issue={127} />,
});
