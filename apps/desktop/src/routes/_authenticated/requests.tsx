import { createFileRoute } from "@tanstack/react-router";
import { PortPendingView } from "@/views/PortPendingView";

export const Route = createFileRoute("/_authenticated/requests")({
  component: () => <PortPendingView title="Booking Requests" issue={121} />,
});
