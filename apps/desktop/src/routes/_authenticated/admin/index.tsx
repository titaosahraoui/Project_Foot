import { createFileRoute, redirect } from "@tanstack/react-router";

/** The Admin area opens on Pitch Owners, as the replaced dashboard's `/admin` did. */
export const Route = createFileRoute("/_authenticated/admin/")({
  beforeLoad: () => {
    throw redirect({ to: "/admin/pitch-owners", replace: true });
  },
});
