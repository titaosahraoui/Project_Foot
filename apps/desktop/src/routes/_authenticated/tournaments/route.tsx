import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { pitchOwnerGate } from "@/lib/auth/gates";

/** Tournaments are for Pitch Owners. An Admin is sent home; the API's role check is the real refusal. */
export const Route = createFileRoute("/_authenticated/tournaments")({
  beforeLoad: ({ context }) => {
    const gate = context.auth.user ? pitchOwnerGate(context.auth.user) : null;
    if (gate) throw redirect(gate);
  },
  component: Outlet,
});
