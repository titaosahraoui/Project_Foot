import { createFileRoute } from "@tanstack/react-router";
import { PortPendingView } from "@/views/PortPendingView";

export const Route = createFileRoute("/_authenticated/schedule")({
  component: () => <PortPendingView title="Pitch Schedule" issue={123} />,
});
