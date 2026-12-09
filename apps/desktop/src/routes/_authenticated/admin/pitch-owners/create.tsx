import { createFileRoute } from "@tanstack/react-router";
import { CreatePitchOwnerView } from "@/views/CreatePitchOwnerView";

export const Route = createFileRoute("/_authenticated/admin/pitch-owners/create")({
  component: CreatePitchOwnerView,
});
