import { createFileRoute } from "@tanstack/react-router";
import { PortPendingView } from "@/views/PortPendingView";

export const Route = createFileRoute("/_authenticated/matches/$id")({
  component: () => <PortPendingView title="Match Fixture" issue={126} />,
});
