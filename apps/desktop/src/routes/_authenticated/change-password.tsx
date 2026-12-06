import { createFileRoute } from "@tanstack/react-router";
import { ChangePasswordView } from "@/views/ChangePasswordView";

export const Route = createFileRoute("/_authenticated/change-password")({
  component: ChangePasswordView,
});
