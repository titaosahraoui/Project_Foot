import { createFileRoute, redirect } from "@tanstack/react-router";
import { adminGate } from "@/lib/auth/gates";
import { AdminLayoutView } from "@/views/AdminLayoutView";

/** The Admin area. Pitch Owners are sent home; the API's role checks are the real refusal. */
export const Route = createFileRoute("/_authenticated/admin")({
  beforeLoad: ({ context }) => {
    const gate = context.auth.user ? adminGate(context.auth.user) : null;
    if (gate) throw redirect(gate);
  },
  component: AdminLayoutView,
});
