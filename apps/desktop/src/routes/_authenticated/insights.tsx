import { createFileRoute, redirect } from "@tanstack/react-router";
import { pitchOwnerGate } from "@/lib/auth/gates";
import { parseInsightsSearch } from "@/lib/insights";
import { InsightsView } from "@/views/InsightsView";

/** Insights. An Admin is sent home; the API's role check is the real refusal. */
export const Route = createFileRoute("/_authenticated/insights")({
  validateSearch: parseInsightsSearch,
  beforeLoad: ({ context }) => {
    const gate = context.auth.user ? pitchOwnerGate(context.auth.user) : null;
    if (gate) throw redirect(gate);
  },
  component: InsightsView,
});
