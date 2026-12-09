import { createFileRoute } from "@tanstack/react-router";
import { PortPendingView } from "@/views/PortPendingView";

export const Route = createFileRoute("/_authenticated/pitches/new")({
  component: () => <PortPendingView title="New Pitch" issue={124} />,
});
