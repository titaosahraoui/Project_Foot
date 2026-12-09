import { createFileRoute } from "@tanstack/react-router";
import { PortPendingView } from "@/views/PortPendingView";

export const Route = createFileRoute("/_authenticated/pitches/$id/")({
  component: () => <PortPendingView title="Pitch Details" issue={124} />,
});
