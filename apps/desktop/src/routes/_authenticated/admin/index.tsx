import { createFileRoute } from "@tanstack/react-router";
import { AdminHomeView } from "@/views/AdminHomeView";

export const Route = createFileRoute("/_authenticated/admin/")({
  component: AdminHomeView,
});
