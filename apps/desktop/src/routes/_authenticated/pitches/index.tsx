import { createFileRoute } from "@tanstack/react-router";
import { PortPendingView } from "@/views/PortPendingView";

export const Route = createFileRoute("/_authenticated/pitches/")({
  component: () => <PortPendingView title="Pitches" issue={124} />,
});
