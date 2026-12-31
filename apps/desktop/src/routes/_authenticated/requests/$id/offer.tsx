import { createFileRoute, redirect } from "@tanstack/react-router";
import { pitchOwnerGate } from "@/lib/auth/gates";
import { TournamentOfferView } from "@/views/TournamentOfferView";

/** An offer for a Player's tournament. Only a Pitch Owner makes one, so an Admin is sent home. */
export const Route = createFileRoute("/_authenticated/requests/$id/offer")({
  beforeLoad: ({ context }) => {
    const gate = context.auth.user ? pitchOwnerGate(context.auth.user) : null;
    if (gate) throw redirect(gate);
  },
  component: TournamentOfferView,
});
